import React, { useState, useEffect, useRef } from 'react';
import './Analytics.css';
import CustomDrawer from './CustomDrawer';
import { useNavigate } from 'react-router-dom';

// Import Chart.js properly
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

const Analytics = () => {
  const navigate = useNavigate();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('monthly');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [availableMonths, setAvailableMonths] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);
  const [fetchError, setFetchError] = useState(null);

  // Refs for charts - removed userActivityChartRef and reportTrendChartRef
  const userChartRef = useRef(null);
  const userTypeChartRef = useRef(null);
  const noiseLevelChartRef = useRef(null);
  const reportStatusChartRef = useRef(null);
  const noiseCategoryChartRef = useRef(null);

  // Chart instances - removed userActivityChart and reportTrendChart
  const [userChart, setUserChart] = useState(null);
  const [userTypeChart, setUserTypeChart] = useState(null);
  const [noiseLevelChart, setNoiseLevelChart] = useState(null);
  const [reportStatusChart, setReportStatusChart] = useState(null);
  const [noiseCategoryChart, setNoiseCategoryChart] = useState(null);

  // API endpoint
  const API_BASE_URL = 'https://backend-noisewatch.onrender.com';

  // Authentication check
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
      const fallbackMonths = [];
      const now = new Date();

      for (let i = 0; i < 6; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const year = date.getFullYear();
        const month = date.getMonth();
        const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
        const monthLabel = date.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long'
        });

        fallbackMonths.push({
          key: monthKey,
          label: monthLabel,
          year: year,
          month: month,
          timestamp: date.getTime()
        });
      }

      setAvailableMonths(fallbackMonths);
      if (!selectedMonth) {
        setSelectedMonth(fallbackMonths[0]);
      }
    }
  };

  // Initial load effect
  useEffect(() => {
    fetchAvailableMonths();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedMonth || selectedPeriod !== 'monthly') {
      fetchDashboardData();
    }
    return () => {
      destroyAllCharts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod, selectedMonth]);

  // fetchDashboardData function
  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setFetchError(null);

      const token = localStorage.getItem('userToken');

      if (!token) {
        console.log('No token found, redirecting to login');
        navigate('/login', { replace: true });
        return;
      }

      const possibleEndpoints = [
        `${API_BASE_URL}/analytics/dashboard`,
        `${API_BASE_URL}/api/analytics/dashboard`,
        `${API_BASE_URL}/analytics/stats`,
        `${API_BASE_URL}/api/analytics/stats`
      ];

      let url = '';
      let response = null;
      let data = null;

      for (const endpoint of possibleEndpoints) {
        try {
          const testUrl = `${endpoint}?period=${selectedPeriod}`;
          console.log(`🔄 Trying endpoint: ${testUrl}`);

          const testResponse = await fetch(testUrl, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          });

          if (testResponse.ok) {
            const testData = await testResponse.json();
            if (testData.success || testData.userStats || testData.reportStats) {
              console.log(`✅ Found working endpoint: ${endpoint}`);
              url = endpoint;
              response = testResponse;
              data = testData;
              break;
            }
          }
        } catch (e) {
          console.log(`❌ Endpoint ${endpoint} failed:`, e.message);
        }
      }

      if (!response) {
        if (selectedPeriod === 'monthly' && selectedMonth) {
          const year = selectedMonth.year;
          const month = selectedMonth.month;
          const startDate = new Date(year, month, 1);
          const endDate = new Date(year, month + 1, 0);

          url = `${API_BASE_URL}/analytics/dashboard?period=custom&startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`;
        } else {
          url = `${API_BASE_URL}/analytics/dashboard?period=${selectedPeriod}`;
        }

        console.log(`📊 Fetching dashboard data from: ${url}`);

        response = await fetch(url, {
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
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        data = await response.json();
      }

      if (data) {
        console.log('✅ Dashboard data received:', data);

        const transformedData = {
          success: data.success || true,
          period: data.period || selectedPeriod,
          userStats: data.userStats || {
            totalUsers: data.totalUsers || 0,
            activeUsers: data.activeUsers || 0,
            newUsers: data.newUsers || 0,
            userGrowth: data.userGrowth || [0, 0, 0, 0, 0, 0, 0],
            userByType: data.userByType || [
              { type: 'user', count: 0 },
              { type: 'admin', count: 0 }
            ]
          },
          reportStats: data.reportStats || {
            totalReports: data.totalReports || 0,
            periodReports: data.periodReports || 0,
            resolvedReports: data.resolvedReports || 0,
            noiseLevels: data.noiseLevels || [
              { level: 'green', count: 0, color: '#4CAF50', percentage: 0 },
              { level: 'yellow', count: 0, color: '#FFC107', percentage: 0 },
              { level: 'red', count: 0, color: '#F44336', percentage: 0 }
            ],
            reportStatus: data.reportStatus || [
              { status: 'pending', count: 0, color: '#FFC107', percentage: 0 },
              { status: 'monitoring', count: 0, color: '#2196F3', percentage: 0 },
              { status: 'resolved', count: 0, color: '#4CAF50', percentage: 0 },
              { status: 'action_required', count: 0, color: '#F44336', percentage: 0 }
            ]
          },
          noiseCategories: data.noiseCategories || [
            { name: 'Music', count: 0, color: '#8B4513' },
            { name: 'Vehicle', count: 0, color: '#DAA520' },
            { name: 'Construction', count: 0, color: '#B8860B' },
            { name: 'Party', count: 0, color: '#8B7355' },
            { name: 'Animal', count: 0, color: '#E67E22' }
          ],
          recentActivity: data.recentActivity || []
        };

        setDashboardData(transformedData);
      } else {
        throw new Error('Failed to load data');
      }

    } catch (error) {
      console.error('❌ Error fetching dashboard data:', error);
      setFetchError(error.message);

      if (process.env.NODE_ENV === 'development') {
        setDashboardData(getSampleData(selectedPeriod));
      }
    } finally {
      setLoading(false);
    }
  };

  // Sample data for development
  const getSampleData = (period) => {
    const getRandomArray = (length, max) => {
      return Array.from({ length }, () => Math.floor(Math.random() * max) + 1);
    };

    return {
      success: true,
      period: period,
      userStats: {
        totalUsers: 1250,
        activeUsers: 890,
        newUsers: 45,
        userGrowth: getRandomArray(7, 20),
        userByType: [
          { type: 'user', count: 1150 },
          { type: 'admin', count: 100 }
        ]
      },
      reportStats: {
        totalReports: 3420,
        periodReports: 450,
        resolvedReports: 280,
        noiseLevels: [
          { level: 'green', count: 1500, color: '#4CAF50', percentage: 44 },
          { level: 'yellow', count: 1200, color: '#FFC107', percentage: 35 },
          { level: 'red', count: 720, color: '#F44336', percentage: 21 }
        ],
        reportStatus: [
          { status: 'pending', count: 150, color: '#FFC107', percentage: 33 },
          { status: 'monitoring', count: 120, color: '#2196F3', percentage: 27 },
          { status: 'resolved', count: 280, color: '#4CAF50', percentage: 62 },
          { status: 'action_required', count: 45, color: '#F44336', percentage: 10 }
        ]
      },
      noiseCategories: [
        { name: 'Music', count: 850, color: '#8B4513' },
        { name: 'Vehicle', count: 620, color: '#DAA520' },
        { name: 'Construction', count: 540, color: '#B8860B' },
        { name: 'Party', count: 380, color: '#8B7355' },
        { name: 'Animal', count: 290, color: '#E67E22' }
      ],
      recentActivity: [
        { id: 1, type: 'report', user: 'John Doe', action: 'submitted a noise report', time: '5 min ago', location: 'Barangay Hall' },
        { id: 2, type: 'registration', user: 'Jane Smith', action: 'registered as new user', time: '15 min ago' },
        { id: 3, type: 'report', user: 'Mike Johnson', action: 'submitted a noise report', time: '25 min ago', location: 'Market Area' },
        { id: 4, type: 'report', user: 'Sarah Wilson', action: 'submitted a noise report', time: '35 min ago', location: 'Residential Area' }
      ]
    };
  };

  useEffect(() => {
    if (!loading && dashboardData) {
      destroyAllCharts();
      setTimeout(() => {
        createCharts();
      }, 200);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, dashboardData, selectedPeriod, selectedMonth]);

  const destroyAllCharts = () => {
    if (userChart) userChart.destroy();
    if (userTypeChart) userTypeChart.destroy();
    if (noiseLevelChart) noiseLevelChart.destroy();
    if (reportStatusChart) reportStatusChart.destroy();
    if (noiseCategoryChart) noiseCategoryChart.destroy();
  };

  const createCharts = () => {
    if (!dashboardData) return;

    console.log('📊 Creating charts with data:', dashboardData);

    const { userStats, reportStats, noiseCategories } = dashboardData;

    // 1. User Growth Chart (Line)
    if (userChartRef.current) {
      const ctx = userChartRef.current.getContext('2d');
      if (userChart) userChart.destroy();

      const growthData = userStats.userGrowth || [0, 0, 0, 0, 0, 0, 0];
      const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

      const chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'New Users',
              data: growthData,
              borderColor: '#8B4513',
              backgroundColor: 'rgba(139, 69, 19, 0.1)',
              borderWidth: 2,
              fill: true,
              tension: 0.4
            }
          ]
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
              text: `User Growth - ${getPeriodTitle()}`,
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
      setUserChart(chart);
    }

    // 2. User Type Chart (Pie)
    if (userTypeChartRef.current && userStats.userByType) {
      const ctx = userTypeChartRef.current.getContext('2d');
      if (userTypeChart) userTypeChart.destroy();

      if (userStats.userByType.some(u => u.count > 0)) {
        const chart = new Chart(ctx, {
          type: 'pie',
          data: {
            labels: userStats.userByType.map(u =>
              u.type === 'user' ? 'Regular Users' : 'Admin Users'
            ),
            datasets: [{
              data: userStats.userByType.map(u => u.count),
              backgroundColor: ['#DAA520', '#8B4513'],
              borderColor: ['#C69500', '#6B3510'],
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
    }

    // 3. Noise Level Chart (Doughnut)
    if (noiseLevelChartRef.current && reportStats.noiseLevels) {
      if (reportStats.noiseLevels.some(n => n.count > 0)) {
        const ctx = noiseLevelChartRef.current.getContext('2d');
        if (noiseLevelChart) noiseLevelChart.destroy();

        const chart = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: reportStats.noiseLevels.map(n =>
              n.level.charAt(0).toUpperCase() + n.level.slice(1)
            ),
            datasets: [{
              data: reportStats.noiseLevels.map(n => n.count),
              backgroundColor: reportStats.noiseLevels.map(n => n.color),
              borderColor: reportStats.noiseLevels.map(n => {
                if (n.level === 'green') return '#388E3C';
                if (n.level === 'yellow') return '#F57C00';
                return '#D32F2F';
              }),
              borderWidth: 1
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '60%',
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
                text: `Noise Level Distribution - ${getPeriodTitle()}`,
                color: '#8B4513',
                font: { size: 14, weight: 'bold' }
              },
              tooltip: {
                callbacks: {
                  label: function (context) {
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
        setNoiseLevelChart(chart);
      }
    }

    // 4. Report Status Chart (Pie)
    if (reportStatusChartRef.current && reportStats.reportStatus) {
      if (reportStats.reportStatus.some(s => s.count > 0)) {
        const ctx = reportStatusChartRef.current.getContext('2d');
        if (reportStatusChart) reportStatusChart.destroy();

        const chart = new Chart(ctx, {
          type: 'pie',
          data: {
            labels: reportStats.reportStatus.map(r =>
              r.status.replace('_', ' ').charAt(0).toUpperCase() +
              r.status.replace('_', ' ').slice(1)
            ),
            datasets: [{
              data: reportStats.reportStatus.map(r => r.count),
              backgroundColor: reportStats.reportStatus.map(r => r.color),
              borderColor: reportStats.reportStatus.map(r => {
                if (r.status === 'resolved') return '#388E3C';
                if (r.status === 'monitoring') return '#1976D2';
                if (r.status === 'pending') return '#F57C00';
                return '#D32F2F';
              }),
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
    }

    // 5. Noise Category Chart (Bar)
    if (noiseCategoryChartRef.current && noiseCategories.length > 0) {
      if (noiseCategories.some(c => c.count > 0)) {
        const ctx = noiseCategoryChartRef.current.getContext('2d');
        if (noiseCategoryChart) noiseCategoryChart.destroy();

        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: noiseCategories.slice(0, 6).map(c => c.name),
            datasets: [{
              label: 'Number of Reports',
              data: noiseCategories.slice(0, 6).map(c => c.count),
              backgroundColor: noiseCategories.slice(0, 6).map(c => c.color || '#8B4513'),
              borderColor: noiseCategories.slice(0, 6).map(c => c.color || '#8B4513'),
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
                text: 'Top Noise Categories',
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
    }
  };

  const openDrawer = () => setDrawerVisible(true);
  const closeDrawer = () => setDrawerVisible(false);

  const refreshAnalytics = () => {
    fetchDashboardData();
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

  const renderNoiseLevelStats = () => (
    <div className="noise-level-stats">
      {dashboardData?.reportStats?.noiseLevels?.map((level, index) => (
        <div key={index} className="noise-level-item">
          <div className="noise-level-header">
            <div className="noise-level-indicator" style={{ backgroundColor: level.color }} />
            <div className="noise-level-name">{level.level?.charAt(0).toUpperCase() + level.level?.slice(1)}</div>
          </div>
          <div className="noise-level-count">{level.count || 0}</div>
          <div className="noise-level-percent">{level.percentage || 0}%</div>
        </div>
      ))}
    </div>
  );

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
              {activity.location && <div className="activity-location">{activity.location}</div>}
            </div>
          </div>
        ))
      ) : (
        <div className="no-activity">
          <span className="material-icons">info</span>
          <div>No recent activity</div>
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

  // Function to check if we should show time-based charts (daily/weekly reports and report trend)
  // eslint-disable-next-line no-unused-vars
  const shouldShowTimeBasedCharts = () => {
    return selectedPeriod !== 'monthly';
  };

  if (loading) {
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
      {/* Header */}
      <div className="analytics-header">
        <div className="header-gradient">
          <div className="header-content">
            <div className="header-top">
              <button onClick={openDrawer} className="header-button">
                <span className="material-icons">menu</span>
              </button>
              <div className="header-actions">
                <button onClick={refreshAnalytics} className="header-button" disabled={loading}>
                  <span className="material-icons">refresh</span>
                </button>
              </div>
            </div>
            <div className="header-title">📈 Analytics Dashboard</div>
            <div className="header-subtitle">
              Comprehensive insights into user activity and report statistics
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
          <span>Error loading data: {fetchError}. {process.env.NODE_ENV === 'development' && 'Using sample data for development.'}</span>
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

      {/* Main Content */}
      <div className="analytics-content">
        {!dashboardData ? (
          <div className="loading-container">
            <div className="loading-spinner large"></div>
            <div className="loading-text">No data available</div>
          </div>
        ) : (
          <>
            {/* Summary Stats */}
            <div className="stats-grid">
              {renderStatCard('Total Users', dashboardData.userStats?.totalUsers, 'people', '#8B4513')}
              {renderStatCard('Active Users', dashboardData.userStats?.activeUsers, 'person', '#DAA520')}
              {renderStatCard('New Users', dashboardData.userStats?.newUsers, 'person_add', '#B8860B')}
              {renderStatCard('Total Reports', dashboardData.reportStats?.totalReports, 'description', '#8B7355')}
              {renderStatCard('Period Reports', dashboardData.reportStats?.periodReports, 'assignment', '#E67E22')}
              {renderStatCard('Resolved Reports', dashboardData.reportStats?.resolvedReports || 0, 'check_circle', '#4CAF50')}
            </div>

            {/* Charts Section */}
            <div className="charts-section">
              <div className="charts-grid">
                {/* User Growth Chart */}
                {dashboardData.userStats && (
                  <div className="chart-card">
                    <div className="chart-header">
                      <div className="chart-title">User Growth</div>
                    </div>
                    <div className="chart-container">
                      <canvas ref={userChartRef} />
                    </div>
                  </div>
                )}

                {/* User Distribution */}
                {dashboardData.userStats?.userByType && dashboardData.userStats.userByType.some(u => u.count > 0) && (
                  <div className="chart-card">
                    <div className="chart-header">
                      <div className="chart-title">User Distribution</div>
                    </div>
                    <div className="chart-container">
                      <canvas ref={userTypeChartRef} />
                    </div>
                  </div>
                )}

                {/* Noise Level Distribution */}
                {dashboardData.reportStats?.noiseLevels && dashboardData.reportStats.noiseLevels.some(n => n.count > 0) && (
                  <div className="chart-card">
                    <div className="chart-header">
                      <div className="chart-title">Noise Level Distribution</div>
                    </div>
                    <div className="chart-container">
                      <canvas ref={noiseLevelChartRef} />
                    </div>
                    <div className="chart-stats">
                      {renderNoiseLevelStats()}
                    </div>
                  </div>
                )}

                {/* Report Status Distribution */}
                {dashboardData.reportStats?.reportStatus && dashboardData.reportStats.reportStatus.some(s => s.count > 0) && (
                  <div className="chart-card">
                    <div className="chart-header">
                      <div className="chart-title">Report Status Distribution</div>
                    </div>
                    <div className="chart-container">
                      <canvas ref={reportStatusChartRef} />
                    </div>
                    <div className="chart-stats">
                      {renderReportStatusStats()}
                    </div>
                  </div>
                )}

                {/* Noise Categories */}
                {dashboardData.noiseCategories?.length > 0 && dashboardData.noiseCategories.some(c => c.count > 0) && (
                  <div className="chart-card">
                    <div className="chart-header">
                      <div className="chart-title">Noise Categories</div>
                    </div>
                    <div className="chart-container">
                      <canvas ref={noiseCategoryChartRef} />
                    </div>
                    <div className="chart-stats">
                      {renderNoiseCategoryStats()}
                    </div>
                  </div>
                )}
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