import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import './AdminDashboard.css';
import CustomDrawer from './CustomDrawer';
import API_BASE_URL from '../utils/api';

// Import Chart.js properly
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [notificationModalVisible, setNotificationModalVisible] = useState(false);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [adminName, setAdminName] = useState('');

  // Data states
  const [dashboardData, setDashboardData] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [fetchError, setFetchError] = useState(null);
  const [apiConnected, setApiConnected] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState('weekly');
  const [aiSummary, setAiSummary] = useState(null);
  
  // State for top locations
  const [topLocations, setTopLocations] = useState([]);

  // Analytics chart refs
  const userChartRef = useRef(null);
  const userTypeChartRef = useRef(null);
  const reportTrendChartRef = useRef(null);

  // Analytics chart instances
  const [userChart, setUserChart] = useState(null);
  const [userTypeChart, setUserTypeChart] = useState(null);
  const [reportTrendChart, setReportTrendChart] = useState(null);

  // API URL
  // Period options
  const periods = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'yearly', label: 'Yearly' }
  ];

  // ========== CHECK AUTHENTICATION ==========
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

  // ========== PROCESS TOP LOCATIONS ==========
  const processTopLocations = useCallback((items) => {
    if (!items || items.length === 0) {
      setTopLocations([]);
      return;
    }

    const locationCounts = {};

    items.forEach(item => {
      // Handle both report objects and activity objects
      let locStr = null;

      // Report object from /reports/get-report
      if (item.location) {
        const loc = item.location;
        if (typeof loc === 'string' && loc.trim()) {
          locStr = loc.trim();
        } else if (typeof loc === 'object') {
          locStr =
            (loc.address && typeof loc.address === 'object' && loc.address.city) ||
            (loc.address && typeof loc.address === 'string' && loc.address) ||
            loc.formattedAddress ||
            loc.city ||
            loc.name ||
            null;
        }
      }

      // Activity object fallback (city field)
      if (!locStr && item.city) locStr = item.city;

      if (locStr && locStr !== 'Unknown Location' && locStr !== 'Unknown location') {
        locationCounts[locStr] = (locationCounts[locStr] || 0) + 1;
      }
    });

    const sortedLocations = Object.entries(locationCounts)
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    setTopLocations(sortedLocations);
  }, []);

  // ========== DESTROY ALL CHARTS ==========
  const destroyAllCharts = useCallback(() => {
    if (userChart) userChart.destroy();
    if (userTypeChart) userTypeChart.destroy();
    if (reportTrendChart) reportTrendChart.destroy();
  }, [userChart, userTypeChart, reportTrendChart]);

  // ========== GET DEFAULT LABELS ==========
  const getDefaultLabels = useCallback((period) => {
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
  }, []);

  // ========== GET PERIOD TITLE ==========
  const getPeriodTitle = useCallback(() => {
    return selectedPeriod.charAt(0).toUpperCase() + selectedPeriod.slice(1);
  }, [selectedPeriod]);

  // ========== CREATE CHARTS ==========
  const createCharts = useCallback(() => {
    if (!dashboardData) return;

    const { userStats, reportStats } = dashboardData;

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
              text: `👥 User & Report Activity - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold', family: "'Inter', sans-serif" }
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
                font: { size: 12, family: "'Inter', sans-serif" }
              }
            },
            title: {
              display: true,
              text: `👤 User Distribution - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold', family: "'Inter', sans-serif" }
            },
            tooltip: {
              backgroundColor: '#3E2C23',
              titleColor: '#FDF5E6',
              bodyColor: '#FDF5E6',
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

    // 3. Report Trend Chart (Line)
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
                font: { size: 12, family: "'Inter', sans-serif" }
              }
            },
            title: {
              display: true,
              text: `📈 Report Trend - ${getPeriodTitle()}`,
              color: '#8B4513',
              font: { size: 14, weight: 'bold', family: "'Inter', sans-serif" }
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
  }, [dashboardData, userChart, userTypeChart, reportTrendChart, selectedPeriod, getDefaultLabels, getPeriodTitle]);

  // ========== GENERATE NOTIFICATIONS ==========
  const generateNotifications = useCallback((activities) => {
    if (!activities || activities.length === 0) return;

    const newNotifications = [];
    const now = new Date();
    const savedUnreadIds = JSON.parse(localStorage.getItem('readNotifications') || '[]');

    activities
      .filter(activity => {
        const activityTime = new Date(activity.timestamp);
        const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
        return activityTime > twoHoursAgo;
      })
      .forEach((activity) => {
        let priority = 'low';
        let title = 'System Activity';

        if (activity.type === 'report') {
          title = 'New Noise Report';
          if (activity.noiseLevel === 'critical') priority = 'critical';
          else if (activity.noiseLevel === 'red') priority = 'emergency';
          else if (activity.noiseLevel === 'yellow') priority = 'high';
          else priority = 'medium';
        } else if (activity.type === 'registration') {
          title = 'New User Registered';
          priority = 'medium';
        }

        const notificationId = `notif-${activity.id}-${new Date(activity.timestamp).getTime()}`;
        const isRead = savedUnreadIds.includes(notificationId);

        newNotifications.push({
          id: notificationId,
          type: activity.type,
          title,
          message: `${activity.user} ${activity.action}`,
          time: activity.time,
          timestamp: activity.timestamp,
          read: isRead,
          priority,
          data: activity
        });
      });

    newNotifications.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    setNotifications(newNotifications.slice(0, 30));
    setUnreadNotifications(newNotifications.filter(n => !n.read).length);
  }, []);

  // ========== FETCH DASHBOARD DATA ==========
  const fetchDashboardData = useCallback(async () => {
    if (!apiConnected) return;

    try {
      setRefreshing(true);
      setFetchError(null);

      console.log(`📊 Fetching dashboard data for period: ${selectedPeriod}`);

      const token = localStorage.getItem('userToken');

      // Fetch analytics dashboard + all reports in parallel for accurate data
      const [analyticsRes, reportsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/analytics/dashboard?period=${selectedPeriod}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${API_BASE_URL}/reports/get-report`, {
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ]);

      if (!analyticsRes.ok) {
        throw new Error(`Failed to fetch dashboard data: ${analyticsRes.status}`);
      }

      const data = await analyticsRes.json();

      if (data.success) {
        console.log('✅ Dashboard data received:', data);
        setDashboardData(data);

        if (data.recentActivity) {
          setRecentActivity(data.recentActivity);
          generateNotifications(data.recentActivity);
        }

        // Use all reports for accurate top locations
        if (reportsRes.ok) {
          const allReports = await reportsRes.json();
          processTopLocations(allReports);
        } else {
          // fallback to recent activity
          processTopLocations(data.recentActivity || []);
        }

        // Fetch AI summary (optional)
        try {
          const aiRes = await fetch(`${API_BASE_URL}/analytics/ai-summary?period=${selectedPeriod}`);
          if (aiRes.ok) {
            const aiData = await aiRes.json();
            if (aiData.success) setAiSummary(aiData);
          }
        } catch (e) { /* non-critical */ }
      } else {
        throw new Error(data.error || 'Failed to load data');
      }

    } catch (error) {
      console.error('❌ Error fetching dashboard data:', error);
      setFetchError(error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiConnected, selectedPeriod, processTopLocations, generateNotifications]);

  // ========== TEST API CONNECTION ==========
  useEffect(() => {
    const testConnection = async () => {
      try {
        console.log(`🔍 Testing connection to: ${API_BASE_URL}/health`);
        const response = await fetch(`${API_BASE_URL}/health`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          mode: 'cors'
        });

        if (response.ok) {
          console.log(`✅ Connected to API at: ${API_BASE_URL}`);
          setApiConnected(true);
          setFetchError(null);
        } else {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
      } catch (error) {
        console.error(`❌ Failed to connect: ${error.message}`);
        setApiConnected(false);
        setFetchError('Cannot connect to server');
        setLoading(false);
      }
    };

    testConnection();

    const clockInterval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => {
      clearInterval(clockInterval);
    };
  }, []);

  // ========== INITIAL LOAD ==========
  useEffect(() => {
    const storedAdmin = localStorage.getItem('adminName') || 'Administrator';
    setAdminName(storedAdmin);
  }, []);

  // Fetch data when API connects
  useEffect(() => {
    if (apiConnected) {
      fetchDashboardData();
    }
  }, [apiConnected, fetchDashboardData]);

  // Fetch data when period changes
  useEffect(() => {
    if (apiConnected) {
      fetchDashboardData();
    }
  }, [selectedPeriod, apiConnected, fetchDashboardData]);

  // Refresh every 30 seconds
  useEffect(() => {
    if (!apiConnected) return;

    const interval = setInterval(() => {
      fetchDashboardData();
    }, 30000);

    return () => clearInterval(interval);
  }, [apiConnected, fetchDashboardData]);

  // ========== CREATE CHARTS EFFECT ==========
  useEffect(() => {
    if (!loading && dashboardData) {
      const timer = setTimeout(() => {
        destroyAllCharts();
        createCharts();
      }, 200);

      return () => clearTimeout(timer);
    }
  }, [loading, dashboardData, destroyAllCharts, createCharts]);

  // ========== NOTIFICATION ACTIONS ==========
  const markAsRead = (id) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    );
    setUnreadNotifications(prev => Math.max(0, prev - 1));

    const savedUnreadIds = JSON.parse(localStorage.getItem('readNotifications') || '[]');
    if (!savedUnreadIds.includes(id)) {
      savedUnreadIds.push(id);
      localStorage.setItem('readNotifications', JSON.stringify(savedUnreadIds));
    }
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadNotifications(0);
    localStorage.setItem('readNotifications', JSON.stringify(notifications.map(n => n.id)));
  };

  const clearAllNotifications = () => {
    if (window.confirm('Are you sure you want to clear all notifications?')) {
      setNotifications([]);
      setUnreadNotifications(0);
      localStorage.removeItem('readNotifications');
    }
  };

  // ========== UI ACTIONS ==========
  const openDrawer = () => setDrawerVisible(true);
  const closeDrawer = () => setDrawerVisible(false);

  const toggleNotificationModal = () => {
    setNotificationModalVisible(!notificationModalVisible);
  };

  const handleViewAllActivity = () => {
    setActivityModalVisible(true);
  };

  const refreshData = () => {
    fetchDashboardData();
  };

  const handlePeriodChange = (period) => {
    setSelectedPeriod(period);
  };

  // ========== RENDER METHODS ==========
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

  const renderTopLocations = () => (
    <div className="top-locations">
      {topLocations.length > 0 ? (
        topLocations.map((item, index) => (
          <div key={index} className="location-item">
            <div className="location-rank">#{index + 1}</div>
            <div className="location-info">
              <div className="location-name">{item.location}</div>
              <div className="location-count">{item.count} report{item.count !== 1 ? 's' : ''}</div>
            </div>
            <div className="location-bar">
              <div 
                className="location-bar-fill" 
                style={{ 
                  width: `${Math.min(100, (item.count / (topLocations[0]?.count || 1)) * 100)}%`,
                  backgroundColor: index === 0 ? '#D35400' : index === 1 ? '#E67E22' : index === 2 ? '#F39C12' : '#F1C40F'
                }}
              />
            </div>
          </div>
        ))
      ) : (
        <div className="no-locations">
          <span className="material-icons" style={{ fontSize: '48px', color: '#D4B48C' }}>place</span>
          <h3 style={{ color: '#8B7355', margin: '10px 0', fontWeight: 600 }}>No Location Data</h3>
          <p style={{ color: '#A39587' }}>Location data will appear here when reports are submitted</p>
        </div>
      )}
    </div>
  );

  const renderRecentActivityList = () => (
    <div className="activity-list">
      {recentActivity.length > 0 ? (
        recentActivity.slice(0, 8).map((activity, index) => (
          <div key={activity.id || index} className="activity-item">
            <div className="activity-icon">
              <span className="material-icons">
                {activity.type === 'report' ? 'volume_up' : 'person_add'}
              </span>
            </div>
            <div className="activity-content">
              <div className="activity-header">
                <div className="activity-user">{activity.user || 'Anonymous'}</div>
                <div className="activity-time">{activity.time}</div>
              </div>
              <div className="activity-action">
                {activity.user} {activity.action}
                {activity.reason && `: ${activity.reason}`}
              </div>
              {activity.location && (
                <div className="activity-location">
                  <span className="material-icons" style={{ fontSize: '14px', marginRight: '4px' }}>place</span>
                  {typeof activity.location === 'object' 
                    ? activity.location.address || activity.location.formattedAddress || 'Location available'
                    : activity.location}
                </div>
              )}
              {activity.type === 'report' && (activity.averageDecibel || activity.distanceCategory || activity.noiseLevel) && (
                <div className="activity-ai-chips">
                  {activity.noiseLevel && (
                    <span className={`activity-chip noise-${activity.noiseLevel}`}>
                      {activity.noiseLevel === 'critical' ? '🔴 Critical'
                        : activity.noiseLevel === 'red' ? '🚨 High'
                        : activity.noiseLevel === 'yellow' ? '⚠️ Medium'
                        : '🟢 Low'}
                    </span>
                  )}
                  {activity.averageDecibel && (
                    <span className="activity-chip decibel">🔊 {activity.averageDecibel} dB</span>
                  )}
                  {activity.distanceCategory && (
                    <span className="activity-chip distance">📏 {activity.distanceCategory}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))
      ) : (
        <div className="no-activity">
          <span className="material-icons" style={{ fontSize: '48px', color: '#D4B48C' }}>info</span>
          <h3 style={{ color: '#8B7355', margin: '10px 0', fontWeight: 600 }}>No Recent Activity</h3>
          <p style={{ color: '#A39587' }}>Activities will appear here when users submit reports or register</p>
        </div>
      )}
    </div>
  );

  const renderActivityModal = () => (
    <div className="notification-modal-overlay" onClick={() => setActivityModalVisible(false)}>
      <div className="notification-modal activity-modal" onClick={(e) => e.stopPropagation()}>
        <div className="notification-modal-header">
          <h2 className="notification-modal-title">
            <span className="material-icons" style={{ color: '#D35400' }}>timeline</span>
            All Activity
          </h2>
          <button className="notification-close-btn" onClick={() => setActivityModalVisible(false)}>
            <span className="material-icons">close</span>
          </button>
        </div>
        <div className="notification-modal-content">
          {recentActivity.length > 0 ? (
            <div className="activity-list-full">
              {recentActivity.map((activity, index) => (
                <div key={activity.id || index} className="activity-item-full">
                  <div className="activity-icon">
                    <span className="material-icons">
                      {activity.type === 'report' ? 'volume_up' : 'person_add'}
                    </span>
                  </div>
                  <div className="activity-info">
                    <div className="activity-user">{activity.user}</div>
                    <div className="activity-time">{activity.time}</div>
                    <div className="activity-action">{activity.action}</div>
                    {activity.location && (
                      <div className="activity-location">
                        <span className="material-icons" style={{ fontSize: '14px' }}>place</span>
                        {typeof activity.location === 'object' 
                          ? activity.location.address || activity.location.formattedAddress || 'Location available'
                          : activity.location}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="no-notifications">
              <span className="material-icons large" style={{ fontSize: '64px', color: '#D4B48C' }}>list_alt</span>
              <h3 style={{ color: '#8B7355' }}>No Activity Found</h3>
              <p style={{ color: '#A39587' }}>There are no activity records to display.</p>
            </div>
          )}
        </div>
        <div className="notification-modal-footer">
          <button className="notification-close-footer-btn" onClick={() => setActivityModalVisible(false)}>
            Close
          </button>
        </div>
      </div>
    </div>
  );

  const formatTime = (date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
    });
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'report': return '📢';
      case 'registration': return '👤';
      default: return '📋';
    }
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'critical': return '#9C27B0';
      case 'emergency': return '#ff4444';
      case 'high': return '#ff8c00';
      case 'medium': return '#ffaa00';
      case 'low': return '#4CAF50';
      default: return '#8B7355';
    }
  };

  if (loading && !refreshing) {
    return (
      <div className="dashboard-container">
        <div className="loading-container fullscreen">
          <div className="loading-spinner large"></div>
          <div className="loading-text">Loading admin dashboard...</div>
          {!apiConnected && (
            <div className="loading-text" style={{ color: '#F44336', marginTop: '10px' }}>
              Cannot connect to server
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      {/* Header */}
      <div className="dashboard-header">
        <div className="header-gradient">
          <div className="header-content">
            <div className="header-top">
              <div className="header-left">
                <button onClick={openDrawer} className="header-button">
                  <span className="material-icons">menu</span>
                </button>
                <div className="header-welcome">
                  <span className="welcome-text">Welcome back,</span>
                  <span className="admin-name">{adminName}</span>
                </div>
                <div className="real-time-clock">
                  <span className="material-icons">schedule</span>
                  <span>{formatTime(currentTime)}</span>
                </div>
              </div>
              <div className="header-right">
                <button onClick={toggleNotificationModal} className="header-button notification-button">
                  <span className="material-icons">notifications</span>
                  {unreadNotifications > 0 && (
                    <span className="notification-badge">{unreadNotifications}</span>
                  )}
                </button>
              </div>
            </div>
            <div className="header-title">
              <span className="material-icons header-title-icon">dashboard</span>
              DASHBOARD OVERVIEW
            </div>
            <div className="header-subtitle">
              ADMIN DASHBOARD | {formatDate(currentTime)}
            </div>
          </div>
        </div>
      </div>

      {/* Period Selector */}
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
        <button onClick={refreshData} className="refresh-button" disabled={refreshing || !apiConnected}>
          <span className="material-icons">{refreshing ? 'sync' : 'refresh'}</span>
        </button>
      </div>

      {/* Period Title */}
      <div className="period-title">
        <span className="period-title-label">Current View:</span>
        <span className="period-title-value">{getPeriodTitle()}</span>
      </div>

      {/* Error Message */}
      {fetchError && (
        <div className="error-message">
          <span className="material-icons">error</span>
          <span>{fetchError}</span>
        </div>
      )}

      {/* Main Content */}
      {apiConnected && dashboardData && (
        <div className="dashboard-content">
          {/* Summary Stats */}
          <div className="stats-grid">
            {renderStatCard('Total Users', dashboardData.userStats?.totalUsers, 'people', '#3E2C23')}
            {renderStatCard('Active Users', dashboardData.userStats?.activeUsers, 'person', '#5D4A36')}
            {renderStatCard('New Users', dashboardData.userStats?.newUsers, 'person_add', '#D35400')}
            {renderStatCard(
              `${getPeriodTitle()} Reports`,
              dashboardData.reportStats?.periodReports,
              'description',
              '#D35400'
            )}
            {renderStatCard('Total Reports (All)', dashboardData.reportStats?.totalReports, 'assignment', '#3E2C23')}
            {renderStatCard('Resolved', dashboardData.reportStats?.resolvedReports || 0, 'check_circle', '#4CAF50')}
            {aiSummary?.summary?.totalAiReports > 0 && renderStatCard('AI Analyzed', aiSummary.summary.totalAiReports, 'psychology', '#9C27B0')}
            {aiSummary?.summary?.avgDecibel > 0 && renderStatCard('Avg Decibel', `${aiSummary.summary.avgDecibel} dB`, 'volume_up', '#2196F3')}
            {aiSummary?.summary?.totalReportable > 0 && renderStatCard('Reportable', aiSummary.summary.totalReportable, 'crisis_alert', '#F44336')}
          </div>

          {/* Top Locations Section */}
          <div className="locations-section">
            <div className="locations-card">
              <div className="locations-header">
                <div className="locations-title">
                  <span className="material-icons">place</span>
                  Top 5 Most Reported Locations
                </div>
                <div className="locations-period">{getPeriodTitle()}</div>
              </div>
              <div className="locations-content">
                {renderTopLocations()}
              </div>
            </div>
          </div>

          {/* Detailed Analytics Section - KEEP THIS */}
          <div className="charts-section" style={{ marginTop: '30px' }}>
            <h2 className="section-title" style={{ color: '#8B4513', marginBottom: '20px' }}>
              <span className="material-icons" style={{ marginRight: '10px' }}>analytics</span>
              Detailed Analytics
            </h2>
            <div className="charts-grid">
              {/* User Growth/Activity Chart */}
              <div className="chart-card full-width">
                <div className="chart-header">
                  <div className="chart-title">
                    <span className="material-icons">trending_up</span>
                    User & Report Activity
                  </div>
                </div>
                <div className="chart-container" style={{ height: '300px' }}>
                  <canvas ref={userChartRef} />
                </div>
              </div>

              {/* User Distribution Chart */}
              <div className="chart-card half-width">
                <div className="chart-header">
                  <div className="chart-title">
                    <span className="material-icons">group</span>
                    User Distribution
                  </div>
                </div>
                <div className="chart-container" style={{ height: '250px' }}>
                  <canvas ref={userTypeChartRef} />
                </div>
              </div>

              {/* Report Trend Chart */}
              <div className="chart-card half-width">
                <div className="chart-header">
                  <div className="chart-title">
                    <span className="material-icons">show_chart</span>
                    Report Trend
                  </div>
                </div>
                <div className="chart-container" style={{ height: '250px' }}>
                  <canvas ref={reportTrendChartRef} />
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="recent-activity-section">
            <div className="activity-card">
              <div className="activity-header">
                <div className="activity-title">
                  <span className="material-icons">history</span>
                  Recent Activity
                </div>
                <button className="view-all-button" onClick={handleViewAllActivity}>
                  <span>View All</span>
                  <span className="material-icons">arrow_forward</span>
                </button>
              </div>
              <div className="activity-content">
                {renderRecentActivityList()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notification Modal */}
      {notificationModalVisible && (
        <div className="notification-modal-overlay" onClick={() => setNotificationModalVisible(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()}>
            <div className="notification-modal-header">
              <h2 className="notification-modal-title">
                <span className="material-icons" style={{ color: '#D35400' }}>notifications</span>
                Notifications
              </h2>
              <div className="notification-modal-actions">
                <button onClick={markAllAsRead} disabled={unreadNotifications === 0} className="mark-read-btn">
                  <span className="material-icons">check</span> Mark all read
                </button>
                <button onClick={clearAllNotifications} disabled={notifications.length === 0} className="clear-btn">
                  <span className="material-icons">delete</span> Clear all
                </button>
                <button onClick={() => setNotificationModalVisible(false)} className="notification-close-btn">
                  <span className="material-icons">close</span>
                </button>
              </div>
            </div>
            <div className="notification-modal-content">
              {notifications.length > 0 ? (
                <div className="notification-list">
                  {notifications.map((notification) => (
                    <div
                      key={notification.id}
                      className={`notification-item ${notification.read ? 'read' : 'unread'}`}
                      onClick={() => markAsRead(notification.id)}
                    >
                      <div className="notification-icon" style={{
                        backgroundColor: `${getPriorityColor(notification.priority)}20`,
                        color: getPriorityColor(notification.priority)
                      }}>
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="notification-content">
                        <h3 className="notification-title">{notification.title}</h3>
                        <p className="notification-message">{notification.message}</p>
                        <span className="notification-time">{notification.time}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="no-notifications">
                  <span className="material-icons large" style={{ fontSize: '64px', color: '#D4B48C' }}>notifications_off</span>
                  <h3 style={{ color: '#8B7355' }}>No notifications</h3>
                  <p style={{ color: '#A39587' }}>You're all caught up!</p>
                </div>
              )}
            </div>
            <div className="notification-modal-footer">
              <div className="notification-stats">
                <span className="stat-number">{unreadNotifications}</span>
                <span className="stat-label">Unread</span>
                <span className="stat-divider">•</span>
                <span className="stat-number">{notifications.length}</span>
                <span className="stat-label">Total</span>
              </div>
              <button onClick={() => setNotificationModalVisible(false)} className="notification-close-footer-btn">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Activity Modal */}
      {activityModalVisible && renderActivityModal()}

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

export default AdminDashboard;