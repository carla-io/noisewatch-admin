import { useState, useEffect, useRef } from 'react';
import './Analytics.css';
import CustomDrawer from './CustomDrawer';
import { useNavigate } from 'react-router-dom';
import API_BASE_URL from '../utils/api';
import { downloadAnalyticsPDF, emailAnalyticsReport, captureCharts } from './analyticsReport';

// Import Chart.js properly
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

const Analytics = () => {
  const navigate = useNavigate();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState('weekly');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [availableMonths, setAvailableMonths] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);
  const [fetchError, setFetchError] = useState(null);

  // Refs for charts
  const userChartRef = useRef(null);
  const userTypeChartRef = useRef(null);
  const noiseLevelChartRef = useRef(null);
  const reportStatusChartRef = useRef(null);
  const noiseCategoryChartRef = useRef(null);
  const reportTrendChartRef = useRef(null);
  const decibelChartRef = useRef(null);
  const distanceChartRef = useRef(null);

  // Chart instances
  const [userChart, setUserChart] = useState(null);
  const [userTypeChart, setUserTypeChart] = useState(null);
  const [noiseLevelChart, setNoiseLevelChart] = useState(null);
  const [reportStatusChart, setReportStatusChart] = useState(null);
  const [noiseCategoryChart, setNoiseCategoryChart] = useState(null);
  const [reportTrendChart, setReportTrendChart] = useState(null);
  const [decibelChart, setDecibelChart] = useState(null);
  const [distanceChart, setDistanceChart] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [topLocations, setTopLocations] = useState([]);
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [emailStatus, setEmailStatus] = useState(null); // { type: 'success'|'error', msg }

  // API endpoint
  useEffect(() => {
    const isAuthenticated = localStorage.getItem('isAuthenticated') === 'true';
    const userToken = localStorage.getItem('userToken');
    const userType = localStorage.getItem('userType');

    if (!isAuthenticated || !userToken || userType !== 'admin') {
      localStorage.removeItem('userToken');
      localStorage.removeItem('userData');
      localStorage.removeItem('isAuthenticated');
      localStorage.removeItem('userId');
      localStorage.removeItem('userType');
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  // Fetch available months for dropdown
  const fetchAvailableMonths = async () => {
    try {
      console.log('📅 Fetching available months...');

      const token = localStorage.getItem('userToken');

      if (!token) {
        console.log('No token found, redirecting to login');
        navigate('/login', { replace: true });
        return;
      }

      const response = await fetch(`${API_BASE_URL}/reports/get-report`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.clear();
          navigate('/login', { replace: true });
          return;
        }
        throw new Error('Failed to fetch reports');
      }

      const reports = await response.json();
      console.log(`📊 Found ${reports.length} reports`);

      const monthsMap = new Map();

      reports.forEach(report => {
        if (report.createdAt) {
          const date = new Date(report.createdAt);
          if (!isNaN(date.getTime())) {
            const year = date.getFullYear();
            const month = date.getMonth();
            const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
            const monthLabel = date.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long'
            });

            if (!monthsMap.has(monthKey)) {
              monthsMap.set(monthKey, {
                key: monthKey,
                label: monthLabel,
                year: year,
                month: month,
                timestamp: date.getTime()
              });
            }
          }
        }
      });

      const monthArray = Array.from(monthsMap.values());
      monthArray.sort((a, b) => b.timestamp - a.timestamp);

      console.log('📅 Available months:', monthArray.map(m => m.label));
      setAvailableMonths(monthArray);

      if (monthArray.length > 0 && !selectedMonth) {
        setSelectedMonth(monthArray[0]);
      }

    } catch (error) {
      console.error('❌ Error fetching months:', error);
      setFetchError('Failed to load available months');
    }
  };

  // Initial load effect
  useEffect(() => {
    fetchAvailableMonths();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedMonth || selectedPeriod !== 'monthly') {
      fetchDashboardData(true);
    }
    return () => {
      destroyAllCharts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod, selectedMonth]);

  // fetchDashboardData function
  const fetchDashboardData = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setFetchError(null);

      const token = localStorage.getItem('userToken');

      if (!token) {
        console.log('No token found, redirecting to login');
        navigate('/login', { replace: true });
        return;
      }

      // Construct URL with period parameter
      let url = `${API_BASE_URL}/analytics/dashboard?period=${selectedPeriod}`;
      
      // Add month filter if monthly is selected — use custom period with exact dates
      if (selectedPeriod === 'monthly' && selectedMonth) {
        const year = selectedMonth.year;
        const month = selectedMonth.month;
        const startDate = new Date(year, month, 1, 0, 0, 0, 0);
        const endDate = new Date(year, month + 1, 0, 23, 59, 59, 999);
        url = `${API_BASE_URL}/analytics/dashboard?period=custom&startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`;
      }

      console.log(`📊 Fetching dashboard data from: ${url}`);

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.clear();
          navigate('/login', { replace: true });
          return;
        }
        if (response.status === 404) {
          throw new Error('Analytics endpoint not found. Please check the API URL.');
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('✅ Dashboard data received:', data);

      setDashboardData(data);

      // Also fetch AI summary + top locations in parallel — match same date range
      try {
        let aiUrl = `${API_BASE_URL}/analytics/ai-summary?period=${selectedPeriod}`;
        let locUrl = `${API_BASE_URL}/analytics/top-locations?period=${selectedPeriod}&limit=5`;
        if (selectedPeriod === 'monthly' && selectedMonth) {
          const sd = new Date(selectedMonth.year, selectedMonth.month, 1, 0, 0, 0, 0);
          const ed = new Date(selectedMonth.year, selectedMonth.month + 1, 0, 23, 59, 59, 999);
          const range = `period=custom&startDate=${sd.toISOString()}&endDate=${ed.toISOString()}`;
          aiUrl  = `${API_BASE_URL}/analytics/ai-summary?${range}`;
          locUrl = `${API_BASE_URL}/analytics/top-locations?${range}&limit=5`;
        }
        const [aiRes, locRes] = await Promise.all([
          fetch(aiUrl,  { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }),
          fetch(locUrl, { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }),
        ]);
        if (aiRes.ok)  { const aiData  = await aiRes.json();  if (aiData.success)  setAiSummary(aiData); }
        if (locRes.ok) { const locData = await locRes.json(); if (locData.success) setTopLocations(locData.topLocations || []); }
      } catch (e) { /* optional */ }

    } catch (error) {
      console.error('❌ Error fetching dashboard data:', error);
      setFetchError(error.message);
      setDashboardData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!loading && dashboardData) {
      destroyAllCharts();
      // Small timeout to ensure DOM is ready
      setTimeout(() => {
        createCharts();
      }, 100);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, dashboardData, aiSummary, selectedPeriod, selectedMonth]);

  const destroyAllCharts = () => {
    if (userChart) userChart.destroy();
    if (userTypeChart) userTypeChart.destroy();
    if (noiseLevelChart) noiseLevelChart.destroy();
    if (reportStatusChart) reportStatusChart.destroy();
    if (noiseCategoryChart) noiseCategoryChart.destroy();
    if (reportTrendChart) reportTrendChart.destroy();
    if (decibelChart) decibelChart.destroy();
    if (distanceChart) distanceChart.destroy();
  };

  const createCharts = () => {
    if (!dashboardData) return;

    console.log('📊 Creating charts with real data:', dashboardData);

    const { userStats, reportStats, noiseCategories } = dashboardData;

    // 1. User Growth/Activity Chart (Line)
    if (userChartRef.current) {
      const ctx = userChartRef.current.getContext('2d');
      if (userChart) userChart.destroy();

      const growthData = userStats?.userGrowth || [];
      const activityData = userStats?.userActivity || [];
      const labels = userStats?.activityLabels || getDefaultLabels(selectedPeriod);

      const datasets = [];
      
      if (growthData.length > 0 && growthData.some(val => val > 0)) {
        datasets.push({
          label: 'New Users',
          data: growthData,
          borderColor: '#8B4513',
          backgroundColor: 'rgba(139, 69, 19, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.4,
          yAxisID: 'y'
        });
      }
      
      if (activityData.length > 0 && activityData.some(val => val > 0)) {
        datasets.push({
          label: 'Reports',
          data: activityData,
          borderColor: '#DAA520',
          backgroundColor: 'rgba(218, 165, 32, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.4,
          yAxisID: 'y1'
        });
      }

      // Always create chart, even with empty datasets
      const chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: datasets.length > 0 ? datasets : [{
            label: 'No Data',
            data: Array(labels.length).fill(0),
            borderColor: '#CCCCCC',
            backgroundColor: 'rgba(200, 200, 200, 0.1)',
            borderWidth: 1,
            fill: true,
            tension: 0.4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              labels: {
                color: '#333',
                font: { size: 12 }
              }
            },
            title: {
              display: true,
              text: `User & Report Activity - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold' }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              position: 'left',
              title: {
                display: true,
                text: 'New Users'
              },
              ticks: {
                stepSize: 1,
                precision: 0,
                callback: function (value) {
                  if (Number.isInteger(value)) return value;
                }
              }
            },
            y1: {
              beginAtZero: true,
              position: 'right',
              title: {
                display: true,
                text: 'Reports'
              },
              grid: {
                drawOnChartArea: false
              },
              ticks: {
                stepSize: 1,
                precision: 0,
                callback: function (value) {
                  if (Number.isInteger(value)) return value;
                }
              }
            }
          }
        }
      });
      setUserChart(chart);
    }

    // 2. User Type Chart (Pie)
    if (userTypeChartRef.current) {
      const ctx = userTypeChartRef.current.getContext('2d');
      if (userTypeChart) userTypeChart.destroy();

      const hasData = userStats?.userByType?.some(u => u.count > 0) || false;
      
      const chart = new Chart(ctx, {
        type: 'pie',
        data: {
          labels: hasData 
            ? userStats.userByType.map(u => u.type === 'user' ? 'Regular Users' : 'Admin Users')
            : ['No Data'],
          datasets: [{
            data: hasData 
              ? userStats.userByType.map(u => u.count)
              : [1],
            backgroundColor: hasData ? ['#DAA520', '#8B4513'] : ['#CCCCCC'],
            borderColor: hasData ? ['#C69500', '#6B3510'] : ['#AAAAAA'],
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              labels: {
                color: '#333',
                font: { size: 12 }
              }
            },
            title: {
              display: true,
              text: `User Distribution - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold' }
            },
            tooltip: {
              callbacks: {
                label: function (context) {
                  if (!hasData) return 'No data available';
                  const label = context.label || '';
                  const value = context.raw || 0;
                  const total = context.dataset.data.reduce((a, b) => a + b, 0);
                  const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
                  return `${label}: ${value} (${percentage}%)`;
                }
              }
            }
          }
        }
      });
      setUserTypeChart(chart);
    }

    // 3. Noise Level Chart (Doughnut) — handles critical
    if (noiseLevelChartRef.current) {
      const ctx = noiseLevelChartRef.current.getContext('2d');
      if (noiseLevelChart) noiseLevelChart.destroy();

      const hasData = reportStats?.noiseLevels?.some(n => n.count > 0) || false;
      const periodTotal = reportStats?.periodReports || reportStats?.totalReports || 0;
      const colorMap = { green: '#4CAF50', yellow: '#FFC107', red: '#F44336', critical: '#9C27B0' };
      const borderMap = { green: '#388E3C', yellow: '#F57C00', red: '#D32F2F', critical: '#6A1B9A' };
      
      const chart = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: hasData 
            ? reportStats.noiseLevels.map(n => n.level.charAt(0).toUpperCase() + n.level.slice(1))
            : ['No Data'],
          datasets: [{
            data: hasData 
              ? reportStats.noiseLevels.map(n => n.count)
              : [1],
            backgroundColor: hasData 
              ? reportStats.noiseLevels.map(n => colorMap[n.level] || n.color)
              : ['#CCCCCC'],
            borderColor: hasData 
              ? reportStats.noiseLevels.map(n => borderMap[n.level] || '#999')
              : ['#AAAAAA'],
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '60%',
          plugins: {
            legend: { position: 'top', labels: { color: '#333', font: { size: 12 } } },
            title: { display: true, text: `Noise Level Distribution - ${getPeriodTitle()}`, color: '#8B4513', font: { size: 14, weight: 'bold' } },
            tooltip: {
              callbacks: {
                label: function (context) {
                  if (!hasData) return 'No data available';
                  const value = context.raw || 0;
                  const percentage = periodTotal > 0 ? Math.round((value / periodTotal) * 100) : 0;
                  return `${context.label}: ${value} reports (${percentage}%)`;
                }
              }
            }
          }
        }
      });
      setNoiseLevelChart(chart);
    }

    // 4. Report Status Chart (Pie)
    if (reportStatusChartRef.current) {
      const ctx = reportStatusChartRef.current.getContext('2d');
      if (reportStatusChart) reportStatusChart.destroy();

      const hasData = reportStats?.reportStatus?.some(s => s.count > 0) || false;
      
      const chart = new Chart(ctx, {
        type: 'pie',
        data: {
          labels: hasData 
            ? reportStats.reportStatus.map(r =>
                r.status.replace('_', ' ').charAt(0).toUpperCase() +
                r.status.replace('_', ' ').slice(1)
              )
            : ['No Data'],
          datasets: [{
            data: hasData 
              ? reportStats.reportStatus.map(r => r.count)
              : [1],
            backgroundColor: hasData 
              ? reportStats.reportStatus.map(r => r.color)
              : ['#CCCCCC'],
            borderColor: hasData 
              ? reportStats.reportStatus.map(r => {
                  if (r.status === 'resolved') return '#388E3C';
                  if (r.status === 'monitoring') return '#1976D2';
                  if (r.status === 'pending') return '#F57C00';
                  return '#D32F2F';
                })
              : ['#AAAAAA'],
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              labels: {
                color: '#333',
                font: { size: 12 }
              }
            },
            title: {
              display: true,
              text: `Report Status - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold' }
            },
            tooltip: {
              callbacks: {
                label: function (context) {
                  if (!hasData) return 'No data available';
                  const label = context.label || '';
                  const value = context.raw || 0;
                  const total = context.dataset.data.reduce((a, b) => a + b, 0);
                  const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
                  return `${label}: ${value} reports (${percentage}%)`;
                }
              }
            }
          }
        }
      });
      setReportStatusChart(chart);
    }

    // 5. Noise Category Chart (Bar)
    if (noiseCategoryChartRef.current) {
      const ctx = noiseCategoryChartRef.current.getContext('2d');
      if (noiseCategoryChart) noiseCategoryChart.destroy();

      const hasData = noiseCategories?.some(c => c.count > 0) || false;
      
      const chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: hasData 
            ? noiseCategories.slice(0, 6).map(c => c.name)
            : ['No Data'],
          datasets: [{
            label: 'Number of Reports',
            data: hasData 
              ? noiseCategories.slice(0, 6).map(c => c.count)
              : [0],
            backgroundColor: hasData 
              ? noiseCategories.slice(0, 6).map(c => c.color || '#8B4513')
              : ['#CCCCCC'],
            borderColor: hasData 
              ? noiseCategories.slice(0, 6).map(c => c.color || '#8B4513')
              : ['#AAAAAA'],
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            title: {
              display: true,
              text: `Top Noise Categories - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold' }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                stepSize: 1,
                precision: 0,
                callback: function (value) {
                  if (Number.isInteger(value)) return value;
                }
              }
            }
          }
        }
      });
      setNoiseCategoryChart(chart);
    }

    // 6. Report Trend Chart (Line)
    if (reportTrendChartRef.current) {
      const ctx = reportTrendChartRef.current.getContext('2d');
      if (reportTrendChart) reportTrendChart.destroy();

      const trendData = reportStats?.reportTrend || [];
      const labels = reportStats?.trendLabels || getDefaultLabels(selectedPeriod);
      const hasData = trendData.some(val => val > 0);

      const chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [{
            label: 'Report Trend',
            data: hasData ? trendData : Array(labels.length).fill(0),
            borderColor: hasData ? '#F44336' : '#CCCCCC',
            backgroundColor: hasData ? 'rgba(244, 67, 54, 0.1)' : 'rgba(200, 200, 200, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              labels: {
                color: '#333',
                font: { size: 12 }
              }
            },
            title: {
              display: true,
              text: `Report Trend - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold' }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                stepSize: 1,
                precision: 0,
                callback: function (value) {
                  if (Number.isInteger(value)) return value;
                }
              }
            }
          }
        }
      });
      setReportTrendChart(chart);
    }

    // 7. AI Top Detections Chart (horizontal bar)
    if (decibelChartRef.current) {
      const ctx = decibelChartRef.current.getContext('2d');
      if (decibelChart) decibelChart.destroy();
      const hasData = aiSummary?.topDetections?.length > 0;
      const chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: hasData ? aiSummary.topDetections.map(d => d.detection) : [],
          datasets: [{ label: 'Reports', data: hasData ? aiSummary.topDetections.map(d => d.count) : [], backgroundColor: 'rgba(33,150,243,0.7)', borderColor: '#1565C0', borderWidth: 1 }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false }, title: { display: true, text: 'Top AI Detections', color: '#8B4513', font: { size: 14, weight: 'bold' } } },
          scales: { x: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } }, y: { ticks: { font: { size: 12 } } } }
        }
      });
      setDecibelChart(chart);
    }

    // 8. Distance Distribution Chart (horizontal bar)
    if (distanceChartRef.current) {
      const ctx = distanceChartRef.current.getContext('2d');
      if (distanceChart) distanceChart.destroy();
      const hasData = aiSummary?.distanceDistribution?.length > 0;
      const distColors = { 'Very Close': '#F44336', 'Close': '#FF9800', 'Moderate': '#FFC107', 'Far': '#4CAF50', 'Very Far': '#2196F3', 'Unknown': '#9E9E9E' };
      const chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: hasData ? aiSummary.distanceDistribution.map(d => d.category) : [],
          datasets: [{ label: 'Reports', data: hasData ? aiSummary.distanceDistribution.map(d => d.count) : [], backgroundColor: hasData ? aiSummary.distanceDistribution.map(d => distColors[d.category] || '#8B4513') : [], borderWidth: 1 }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            title: { display: true, text: 'Distance Distribution (AI)', color: '#8B4513', font: { size: 14, weight: 'bold' } },
            tooltip: { callbacks: { label: (c) => { const total = c.dataset.data.reduce((a, b) => a + b, 0); return `${c.label}: ${c.raw} (${Math.round((c.raw / total) * 100)}%)`; } } }
          },
          scales: { x: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } }, y: { ticks: { font: { size: 12 } } } }
        }
      });
      setDistanceChart(chart);
    }
  };

  // Get default labels based on period (only used when API doesn't provide labels)
  const getDefaultLabels = (period) => {
    switch (period) {
      case 'daily':
        return Array.from({ length: 24 }, (_, i) => {
          const hour = i;
          return hour === 0 ? '12 AM' :
            hour === 12 ? '12 PM' :
              hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
        });
      case 'weekly':
        return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      case 'monthly':
        return Array.from({ length: 30 }, (_, i) => `${i + 1}`);
      case 'yearly':
        return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      default:
        return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    }
  };

  const openDrawer = () => setDrawerVisible(true);
  const closeDrawer = () => setDrawerVisible(false);

  const handleDownloadPDF = () => {
    if (!dashboardData) return;
    setPdfLoading(true);
    setTimeout(() => {
      try {
        const chartImages = captureCharts({
          userChart:          userChartRef,
          userTypeChart:      userTypeChartRef,
          noiseLevelChart:    noiseLevelChartRef,
          reportStatusChart:  reportStatusChartRef,
          noiseCategoryChart: noiseCategoryChartRef,
          reportTrendChart:   reportTrendChartRef,
          decibelChart:       decibelChartRef,
          distanceChart:      distanceChartRef,
        });
        downloadAnalyticsPDF(dashboardData, aiSummary, getPeriodTitle(), chartImages, topLocations)
          .finally(() => setPdfLoading(false));
      } catch (e) {
        console.error('PDF generation error:', e);
        setPdfLoading(false);
      }
    }, 50);
  };

  const handleSendEmail = async () => {
    if (!dashboardData || !emailInput.trim()) return;
    setPdfLoading(true);
    try {
      const chartImages = captureCharts({
        userChart:          userChartRef,
        userTypeChart:      userTypeChartRef,
        noiseLevelChart:    noiseLevelChartRef,
        reportStatusChart:  reportStatusChartRef,
        noiseCategoryChart: noiseCategoryChartRef,
        reportTrendChart:   reportTrendChartRef,
        decibelChart:       decibelChartRef,
        distanceChart:      distanceChartRef,
      });
      await emailAnalyticsReport(dashboardData, aiSummary, getPeriodTitle(), emailInput.trim(), chartImages, topLocations);
      setEmailStatus({ type: 'success', msg: `Report sent to ${emailInput.trim()}` });
    } catch (e) {
      console.error('Email error:', e);
      setEmailStatus({ type: 'error', msg: e.message || 'Failed to send email.' });
    } finally {
      setPdfLoading(false);
      setEmailModalVisible(false);
      setEmailInput('');
      setTimeout(() => setEmailStatus(null), 5000);
    }
  };

  const refreshAnalytics = () => {
    fetchDashboardData(true);
  };

  const handlePeriodChange = (period) => {
    setSelectedPeriod(period);
    if (period !== 'monthly') {
      setSelectedMonth(null);
    } else {
      if (availableMonths.length > 0) {
        setSelectedMonth(availableMonths[0]);
      }
    }
  };

  const periods = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'yearly', label: 'Yearly' }
  ];

  const renderStatCard = (title, value, icon, color) => (
    <div className="stat-card" style={{ borderLeftColor: color }}>
      <div className="stat-header">
        <span className="material-icons stat-icon" style={{ color }}>{icon}</span>
        <div className="stat-title">{title}</div>
      </div>
      <div className="stat-content">
        <div className="stat-value">{value || 0}</div>
      </div>
    </div>
  );

  const renderNoiseLevelStats = () => {
    const colorMap = { green: '#4CAF50', yellow: '#FFC107', red: '#F44336', critical: '#9C27B0' };
    return (
      <div className="noise-level-stats">
        {dashboardData?.reportStats?.noiseLevels?.map((level, index) => (
          <div key={index} className="noise-level-item">
            <div className="noise-level-header">
              <div className="noise-level-indicator" style={{ backgroundColor: colorMap[level.level] || level.color }} />
              <div className="noise-level-name">{level.level?.charAt(0).toUpperCase() + level.level?.slice(1)}</div>
            </div>
            <div className="noise-level-count">{level.count || 0}</div>
            <div className="noise-level-percent">{level.percentage || 0}%</div>
          </div>
        ))}
      </div>
    );
  };

  const renderReportStatusStats = () => (
    <div className="report-status-stats">
      {dashboardData?.reportStats?.reportStatus?.map((status, index) => (
        <div key={index} className="status-item">
          <div className="status-header">
            <div className="status-indicator" style={{ backgroundColor: status.color }} />
            <div className="status-name">
              {status.status?.replace('_', ' ').charAt(0).toUpperCase() + status.status?.replace('_', ' ').slice(1)}
            </div>
          </div>
          <div className="status-count">{status.count || 0}</div>
          <div className="status-percent">{status.percentage || 0}%</div>
        </div>
      ))}
    </div>
  );

  const renderNoiseCategoryStats = () => (
    <div className="noise-category-stats">
      {dashboardData?.noiseCategories?.slice(0, 5).map((category, index) => (
        <div key={index} className="category-item">
          <div className="category-header">
            <div className="category-indicator" style={{ backgroundColor: category.color || '#8B4513' }} />
            <div className="category-name">{category.name}</div>
          </div>
          <div className="category-count">{category.count}</div>
        </div>
      ))}
    </div>
  );

  // FIXED: Handle location object properly + AI chips
  const renderRecentActivityList = () => (
    <div className="activity-list">
      {dashboardData?.recentActivity?.length > 0 ? (
        dashboardData.recentActivity.map((activity, index) => (
          <div key={activity.id || index} className="activity-item">
            <div className="activity-icon">
              <span className="material-icons">
                {activity.type === 'report' ? 'volume_up' : 'person_add'}
              </span>
            </div>
            <div className="activity-content">
              <div className="activity-header">
                <div className="activity-user">{activity.user || 'Anonymous'}</div>
                <div className="activity-time">{activity.time || 'Just now'}</div>
              </div>
              <div className="activity-action">
                {activity.user} {activity.action}
                {activity.reason && `: ${activity.reason}`}
              </div>
              {activity.location && (
                <div className="activity-location">
                  📍 {typeof activity.location === 'object'
                    ? activity.location.address || activity.location.formattedAddress || 'Location available'
                    : activity.location}
                </div>
              )}
              {activity.type === 'report' && (activity.averageDecibel || activity.distanceCategory || activity.noiseLevel) && (
                <div className="activity-ai-chips">
                  {activity.noiseLevel && (
                    <span className={`activity-chip noise-${activity.noiseLevel}`}>
                      {activity.noiseLevel === 'critical' ? '🔴 Critical' : activity.noiseLevel === 'red' ? '🚨 High' : activity.noiseLevel === 'yellow' ? '⚠️ Medium' : '🟢 Low'}
                    </span>
                  )}
                  {activity.averageDecibel && <span className="activity-chip decibel">🔊 {activity.averageDecibel} dB</span>}
                  {activity.distanceCategory && <span className="activity-chip distance">📏 {activity.distanceCategory}</span>}
                </div>
              )}
            </div>
          </div>
        ))
      ) : (
        <div className="no-activity">
          <span className="material-icons">info</span>
          <div>No recent activity for this period</div>
        </div>
      )}
    </div>
  );

  const getPeriodTitle = () => {
    if (selectedPeriod === 'monthly' && selectedMonth) {
      return selectedMonth.label;
    }
    return selectedPeriod.charAt(0).toUpperCase() + selectedPeriod.slice(1);
  };

  if (loading && !refreshing) {
    return (
      <div className="analytics-container">
        <div className="loading-container fullscreen">
          <div className="loading-spinner large"></div>
          <div className="loading-text">Loading analytics...</div>
          {fetchError && (
            <div className="error-message" style={{ marginTop: '20px', color: '#F44336' }}>
              Error: {fetchError}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="analytics-container">
      {/* Refresh overlay - subtle spinner on period change */}
      {refreshing && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(255,255,255,0.4)',
          zIndex: 999, display: 'flex', alignItems: 'center', justifyContent: 'center',
          pointerEvents: 'none'
        }}>
          <div style={{
            background: 'rgba(255,255,255,0.95)', borderRadius: '12px',
            padding: '16px 28px', display: 'flex', alignItems: 'center', gap: '12px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.12)'
          }}>
            <div className="loading-spinner"></div>
            <span style={{ color: '#8B4513', fontWeight: 600 }}>Updating...</span>
          </div>
        </div>
      )}
      {/* Header */}
      <div className="analytics-header">
        <div className="header-gradient">
          <div className="header-content">
            <div className="header-top">
              <button onClick={openDrawer} className="header-button">
                <span className="material-icons">menu</span>
              </button>
              <div className="header-actions">
                <button onClick={refreshAnalytics} className="header-button" disabled={refreshing}>
                  <span className="material-icons" style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }}>refresh</span>
                </button>
                <button
                  onClick={handleDownloadPDF}
                  className="header-button"
                  disabled={!dashboardData || pdfLoading}
                  title="Download PDF Report"
                >
                  <span className="material-icons">{pdfLoading ? 'hourglass_empty' : 'picture_as_pdf'}</span>
                </button>
                <button
                  onClick={() => setEmailModalVisible(true)}
                  className="header-button"
                  disabled={!dashboardData || pdfLoading}
                  title="Send Report via Email"
                >
                  <span className="material-icons">email</span>
                </button>
              </div>
            </div>
            <div className="header-title">
              <span className="material-icons header-title-icon">analytics</span>
              ANALYTICS DASHBOARD
            </div>
            <div className="header-subtitle">
              Real-time insights into user activity and report statistics
            </div>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {fetchError && (
        <div className="error-message" style={{
          backgroundColor: '#FFEBEE',
          color: '#F44336',
          padding: '15px',
          margin: '20px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <span className="material-icons">error</span>
          <span>Error loading data: {fetchError}</span>
        </div>
      )}

      {/* Time Period Selector with Month Dropdown */}
      <div className="period-selector">
        <div className="period-content">
          {periods.map((period) => (
            <button
              key={period.id}
              className={`period-button ${selectedPeriod === period.id ? 'period-button-active' : ''}`}
              onClick={() => handlePeriodChange(period.id)}
            >
              {period.label}
            </button>
          ))}
        </div>

        {/* Month Dropdown - Only show when Monthly is selected */}
        {selectedPeriod === 'monthly' && (
          <div className="month-selector">
            <span className="material-icons month-icon">calendar_today</span>
            <select
              className="month-dropdown"
              value={selectedMonth?.key || ''}
              onChange={(e) => {
                const month = availableMonths.find(m => m.key === e.target.value);
                if (month) {
                  setSelectedMonth(month);
                }
              }}
              disabled={loading || availableMonths.length === 0}
            >
              {availableMonths.length === 0 ? (
                <option value="">No months available</option>
              ) : (
                availableMonths.map((month) => (
                  <option key={month.key} value={month.key}>
                    {month.label}
                  </option>
                ))
              )}
            </select>
          </div>
        )}
      </div>

      {/* Period Title */}
      <div className="period-title">
        <span className="period-title-label">Current View:</span>
        <span className="period-title-value">{getPeriodTitle()}</span>
      </div>

      {/* Export Actions */}
      {dashboardData && (
        <div style={{
          display: 'flex', gap: '10px', padding: '0 20px 14px',
          justifyContent: 'flex-end', flexWrap: 'wrap'
        }}>
          <button
            onClick={handleDownloadPDF}
            disabled={pdfLoading}
            style={{
              display: 'flex', alignItems: 'center', gap: '7px',
              padding: '9px 18px', borderRadius: '8px', border: 'none',
              background: 'linear-gradient(135deg, #8B4513, #5D4A36)',
              color: '#FDF5E6', fontWeight: 600, fontSize: '13px',
              cursor: pdfLoading ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 8px rgba(139,69,19,0.25)'
            }}
          >
            <span className="material-icons" style={{ fontSize: '18px' }}>
              {pdfLoading ? 'hourglass_empty' : 'picture_as_pdf'}
            </span>
            Download PDF
          </button>
          <button
            onClick={() => setEmailModalVisible(true)}
            disabled={pdfLoading}
            style={{
              display: 'flex', alignItems: 'center', gap: '7px',
              padding: '9px 18px', borderRadius: '8px',
              border: '1.5px solid #8B4513',
              background: '#FDF5E6', color: '#8B4513',
              fontWeight: 600, fontSize: '13px',
              cursor: pdfLoading ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 8px rgba(139,69,19,0.1)'
            }}
          >
            <span className="material-icons" style={{ fontSize: '18px' }}>email</span>
            Send via Email
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="analytics-content">
        {!dashboardData ? (
          <div className="loading-container">
            <div className="loading-spinner large"></div>
            <div className="loading-text">No data available</div>
            {fetchError && (
              <button 
                onClick={refreshAnalytics} 
                className="retry-button"
                style={{
                  marginTop: '20px',
                  padding: '10px 20px',
                  backgroundColor: '#8B4513',
                  color: 'white',
                  border: 'none',
                  borderRadius: '5px',
                  cursor: 'pointer'
                }}
              >
                Retry
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Summary Stats */}
            <div className="stats-grid">
              {renderStatCard('Total Users', dashboardData.userStats?.totalUsers, 'people', '#8B4513')}
              {renderStatCard('Active Users', dashboardData.userStats?.activeUsers, 'person', '#DAA520')}
              {renderStatCard('New Users', dashboardData.userStats?.newUsers, 'person_add', '#B8860B')}
              {renderStatCard(
                selectedPeriod === 'monthly' && selectedMonth ? `${selectedMonth.label} Reports` : 'Period Reports',
                dashboardData.reportStats?.periodReports,
                'description',
                '#8B7355'
              )}
              {renderStatCard('Total Reports (All)', dashboardData.reportStats?.totalReports, 'assignment', '#E67E22')}
              {renderStatCard('Resolved Reports', dashboardData.reportStats?.resolvedReports || 0, 'check_circle', '#4CAF50')}
              {aiSummary?.summary?.totalAiReports > 0 && renderStatCard('AI Analyzed', aiSummary.summary.totalAiReports, 'psychology', '#9C27B0')}
              {aiSummary?.summary?.avgDecibel > 0 && renderStatCard('Avg Decibel', `${aiSummary.summary.avgDecibel} dB`, 'volume_up', '#2196F3')}
              {aiSummary?.summary?.totalReportable > 0 && renderStatCard('Reportable', aiSummary.summary.totalReportable, 'crisis_alert', '#F44336')}
            </div>

            {/* Charts Section - All charts are always visible */}
            <div className="charts-section">
              <div className="charts-grid">
                {/* User Activity — full width, tall */}
                <div className="chart-card full-width">
                  <div className="chart-header">
                    <div className="chart-title">User &amp; Report Activity</div>
                  </div>
                  <div className="chart-container" style={{ height: '360px' }}>
                    <canvas ref={userChartRef} />
                  </div>
                </div>

                {/* User Distribution — half width */}
                <div className="chart-card half-width">
                  <div className="chart-header">
                    <div className="chart-title">User Distribution</div>
                  </div>
                  <div className="chart-container" style={{ height: '260px' }}>
                    <canvas ref={userTypeChartRef} />
                  </div>
                </div>

                {/* Report Status — half width */}
                <div className="chart-card half-width">
                  <div className="chart-header">
                    <div className="chart-title">Report Status Distribution</div>
                  </div>
                  <div className="chart-container" style={{ height: '260px' }}>
                    <canvas ref={reportStatusChartRef} />
                  </div>
                  <div className="chart-stats">{renderReportStatusStats()}</div>
                </div>

                {/* Report Trend — full width, tall */}
                <div className="chart-card full-width">
                  <div className="chart-header">
                    <div className="chart-title">Report Trend</div>
                  </div>
                  <div className="chart-container" style={{ height: '360px' }}>
                    <canvas ref={reportTrendChartRef} />
                  </div>
                </div>

                {/* Noise Level — half width */}
                <div className="chart-card half-width">
                  <div className="chart-header">
                    <div className="chart-title">Noise Level Distribution</div>
                  </div>
                  <div className="chart-container" style={{ height: '260px' }}>
                    <canvas ref={noiseLevelChartRef} />
                  </div>
                  <div className="chart-stats">{renderNoiseLevelStats()}</div>
                </div>

                {/* Noise Categories — half width */}
                <div className="chart-card half-width">
                  <div className="chart-header">
                    <div className="chart-title">Noise Categories</div>
                  </div>
                  <div className="chart-container" style={{ height: '260px' }}>
                    <canvas ref={noiseCategoryChartRef} />
                  </div>
                  <div className="chart-stats">{renderNoiseCategoryStats()}</div>
                </div>

                {/* AI Top Detections — half width */}
                <div className="chart-card half-width">
                  <div className="chart-header">
                    <div className="chart-title">🤖 Top AI Detections</div>
                  </div>
                  <div className="chart-container" style={{ height: '260px', position: 'relative' }}>
                    <canvas ref={decibelChartRef} />
                    {!aiSummary?.topDetections?.length && (
                      <div className="no-activity" style={{ position: 'absolute', inset: 0 }}>
                        <span className="material-icons">psychology</span>
                        <div>No AI detection data for this period</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Distance Distribution — half width */}
                <div className="chart-card half-width">
                  <div className="chart-header">
                    <div className="chart-title">📍 Distance Distribution</div>
                  </div>
                  <div className="chart-container" style={{ height: '260px', position: 'relative' }}>
                    <canvas ref={distanceChartRef} />
                    {!aiSummary?.distanceDistribution?.length && (
                      <div className="no-activity" style={{ position: 'absolute', inset: 0 }}>
                        <span className="material-icons">place</span>
                        <div>No distance data for this period</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Activity */}
            <div className="recent-activity-section">
              <div className="activity-card">
                <div className="activity-header">
                  <div className="activity-title">Recent Activity</div>
                  <button className="view-all-button">
                    <span>View All</span>
                    <span className="material-icons">arrow_forward</span>
                  </button>
                </div>
                <div className="activity-content">
                  {renderRecentActivityList()}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Email Status Toast */}
      {emailStatus && (
        <div style={{
          position: 'fixed', bottom: '24px', right: '24px', zIndex: 2000,
          padding: '14px 20px', borderRadius: '10px',
          background: emailStatus.type === 'success' ? '#e8f5e9' : '#ffebee',
          border: `1.5px solid ${emailStatus.type === 'success' ? '#4CAF50' : '#F44336'}`,
          color: emailStatus.type === 'success' ? '#2e7d32' : '#c62828',
          fontWeight: 600, fontSize: '13px',
          display: 'flex', alignItems: 'center', gap: '8px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.15)'
        }}>
          <span className="material-icons" style={{ fontSize: '18px' }}>
            {emailStatus.type === 'success' ? 'check_circle' : 'error'}
          </span>
          {emailStatus.msg}
        </div>
      )}

      {/* Email Modal */}
      {emailModalVisible && (
        <div
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(62,44,35,0.6)',
            zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}
          onClick={() => setEmailModalVisible(false)}
        >
          <div
            style={{
              background: '#FDF5E6', borderRadius: '16px', padding: '28px',
              width: '340px', boxShadow: '0 8px 32px rgba(62,44,35,0.3)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
              <span className="material-icons" style={{ color: '#8B4513', fontSize: '28px' }}>email</span>
              <h3 style={{ margin: 0, color: '#3E2C23', fontSize: '16px' }}>Send Analytics Report</h3>
            </div>
            <p style={{ color: '#5D4A36', fontSize: '13px', marginBottom: '16px', lineHeight: 1.5 }}>
              Enter a recipient email address. The PDF report will be generated and sent directly as an attachment.
            </p>
            <label style={{ display: 'block', color: '#8B4513', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
              Recipient Email
            </label>
            <input
              type="email"
              value={emailInput}
              onChange={e => setEmailInput(e.target.value)}
              placeholder="recipient@example.com"
              style={{
                width: '100%', padding: '10px 12px', borderRadius: '8px',
                border: '1.5px solid #DAA520', fontSize: '13px',
                background: '#fff', color: '#3E2C23', boxSizing: 'border-box',
                outline: 'none', marginBottom: '18px'
              }}
            />
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setEmailModalVisible(false); setEmailInput(''); }}
                style={{
                  padding: '9px 18px', borderRadius: '8px', border: '1.5px solid #DAA520',
                  background: 'transparent', color: '#8B4513', fontWeight: 600,
                  fontSize: '13px', cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSendEmail}
                disabled={pdfLoading || !emailInput.trim()}
                style={{
                  padding: '9px 18px', borderRadius: '8px', border: 'none',
                  background: 'linear-gradient(135deg, #8B4513, #5D4A36)',
                  color: '#FDF5E6', fontWeight: 600, fontSize: '13px',
                  cursor: (pdfLoading || !emailInput.trim()) ? 'not-allowed' : 'pointer',
                  opacity: !emailInput.trim() ? 0.6 : 1,
                  display: 'flex', alignItems: 'center', gap: '6px'
                }}
              >
                <span className="material-icons" style={{ fontSize: '16px' }}>send</span>
                {pdfLoading ? 'Preparing...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Drawer */}
      {drawerVisible && (
        <div className="modal-container">
          <div className="overlay" onClick={closeDrawer}></div>
          <div className="drawer-container">
            <CustomDrawer onClose={closeDrawer} />
          </div>
        </div>
      )}
    </div>
  );
};

export default Analytics;