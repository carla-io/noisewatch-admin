import { useState, useEffect, useCallback } from 'react';
import './Export.css';
import CustomDrawer from './CustomDrawer';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import API_BASE_URL from '../utils/api';

const Export = () => {
  const navigate = useNavigate();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exportType, setExportType] = useState('reports');
  const [period, setPeriod] = useState('weekly');
  const [customDateRange, setCustomDateRange] = useState({
    start: new Date(new Date().setDate(new Date().getDate() - 7)),
    end: new Date()
  });
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [data, setData] = useState(null);
  const [previewData, setPreviewData] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [fetchError, setFetchError] = useState(null);
  const [exportFormat, setExportFormat] = useState('pdf');
  const [exportLoading, setExportLoading] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [users, setUsers] = useState([]);

  // Period options
  const periods = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'yearly', label: 'Yearly' },
    { id: 'custom', label: 'Custom Range' }
  ];

  // ✅ MOVE ALL useCallback FUNCTIONS TO THE TOP, BEFORE THE useEffect HOOKS

  const fetchAllUsers = useCallback(async () => {
    try {
      const token = localStorage.getItem('userToken');
      const response = await fetch(`${API_BASE_URL}/user/getAll`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 401) {
        localStorage.clear();
        navigate('/login', { replace: true });
        return;
      }

      if (response.ok) {
        const result = await response.json();
        setUsers(result.users || []);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, [navigate]);

  const filterDataByPeriod = (dataArray, periodType) => {
    const now = new Date();
    let startDate, endDate;

    switch (periodType) {
      case 'daily':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        break;
      case 'weekly': {
        const day = now.getDay(); // 0=Sun
        const diffToMon = (day === 0 ? -6 : 1 - day);
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 0, 0, 0, 0);
        endDate = new Date(startDate);
        endDate.setDate(startDate.getDate() + 6);
        endDate.setHours(23, 59, 59, 999);
        break;
      }
      case 'monthly':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        break;
      case 'yearly':
        startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
        break;
      default:
        return dataArray;
    }

    return dataArray.filter(item => {
      const itemDate = new Date(item.createdAt);
      return itemDate >= startDate && itemDate <= endDate;
    });
  };

  const fetchDataPreview = useCallback(async () => {
    try {
      setLoading(true);
      setFetchError(null);

      const token = localStorage.getItem('userToken');

      if (!token) {
        navigate('/login', { replace: true });
        return;
      }

      let url = '';
      if (exportType === 'reports') {
        url = `${API_BASE_URL}/reports/get-report`;
      } else {
        url = `${API_BASE_URL}/user/getAll`;
      }

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 401) {
        localStorage.clear();
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) throw new Error('Failed to fetch data');

      const result = await response.json();

      let dataArray = [];
      if (exportType === 'reports') {
        dataArray = result || [];
      } else {
        dataArray = result.users || [];
      }

      if (period !== 'custom') {
        dataArray = filterDataByPeriod(dataArray, period);
      }

      setPreviewData(dataArray.slice(0, 5));
      setTotalCount(dataArray.length);
      setData(dataArray);

    } catch (error) {
      console.error('Error fetching data:', error);
      setFetchError(error.message);
    } finally {
      setLoading(false);
    }
  }, [navigate, exportType, period]);

  // ✅ NOW THE useEffect HOOKS THAT USE THESE FUNCTIONS

  // Authentication check
  useEffect(() => {
    const isAuthenticated = localStorage.getItem('isAuthenticated') === 'true';
    const userToken = localStorage.getItem('userToken');
    const userType = localStorage.getItem('userType');

    if (!isAuthenticated || !userToken || userType !== 'admin') {
      // Clear any invalid data
      localStorage.removeItem('userToken');
      localStorage.removeItem('userData');
      localStorage.removeItem('isAuthenticated');
      localStorage.removeItem('userId');
      localStorage.removeItem('userType');
      
      // Redirect to login
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  // Initial data fetch
  useEffect(() => {
    const storedAdmin = localStorage.getItem('adminName') || 'Administrator';
    setAdminName(storedAdmin);

    const clockInterval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    fetchAllUsers();
    fetchDataPreview();

    return () => clearInterval(clockInterval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchAllUsers, fetchDataPreview]); // These are now defined above

  // Fetch data when period or export type changes
  useEffect(() => {
    if (period !== 'custom') {
      fetchDataPreview();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, exportType, fetchDataPreview]); // fetchDataPreview is now defined above

  // Rest of the functions (getUsernameFromId, getLocationString, etc.)
  const getUsernameFromId = (userId) => {
    if (!userId) return 'Unknown User';
    const user = users.find(u => u._id === userId);
    return user ? user.username : 'Unknown User';
  };

  const getLocationString = (location) => {
    if (!location) return 'N/A';

    if (typeof location === 'string') return location;

    if (location.address) {
      if (typeof location.address === 'string') return location.address;
      if (typeof location.address === 'object') {
        return location.address.formattedAddress ||
          location.address.street ||
          location.address.city ||
          JSON.stringify(location.address);
      }
    }

    if (location.formattedAddress) return location.formattedAddress;
    if (location.name) return location.name;
    if (location.city && location.street) return `${location.street}, ${location.city}`;
    if (location.city) return location.city;

    if (location.latitude && location.longitude) {
      return `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`;
    }

    return 'Unknown location';
  };

  const fetchCustomData = async () => {
    try {
      setLoading(true);
      setFetchError(null);

      const token = localStorage.getItem('userToken');

      if (!token) {
        navigate('/login', { replace: true });
        return;
      }

      let url = '';
      if (exportType === 'reports') {
        url = `${API_BASE_URL}/reports/get-report`;
      } else {
        url = `${API_BASE_URL}/user/getAll`;
      }

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 401) {
        localStorage.clear();
        navigate('/login', { replace: true });
        return;
      }

      if (!response.ok) throw new Error('Failed to fetch data');

      const result = await response.json();

      let dataArray = [];
      if (exportType === 'reports') {
        dataArray = result || [];
      } else {
        dataArray = result.users || [];
      }

      const filtered = dataArray.filter(item => {
        const itemDate = new Date(item.createdAt || item.createdAt);
        return itemDate >= customDateRange.start && itemDate <= customDateRange.end;
      });

      setPreviewData(filtered.slice(0, 5));
      setTotalCount(filtered.length);
      setData(filtered);

    } catch (error) {
      console.error('Error fetching custom data:', error);
      setFetchError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePeriodChange = (periodId) => {
    setPeriod(periodId);
    setShowCustomDate(periodId === 'custom');
    if (periodId !== 'custom') {
      fetchDataPreview();
    }
  };

  const handleCustomDateChange = (type, value) => {
    setCustomDateRange(prev => ({
      ...prev,
      [type]: new Date(value)
    }));
  };

  const applyCustomFilter = () => {
    fetchCustomData();
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDateShort = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getPeriodLabel = () => {
    if (period === 'custom') {
      return `${customDateRange.start.toLocaleDateString()} to ${customDateRange.end.toLocaleDateString()}`;
    }
    return periods.find(p => p.id === period)?.label || 'Weekly';
  };

  const removeEmojis = (str) => {
    if (typeof str !== 'string') return str;
    return str.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF])/g, '');
  };

  // Export to Excel
  const exportToExcel = () => {
    try {
      setExportLoading(true);

      let worksheetData = [];
      let fileName = '';

      if (exportType === 'reports') {
        worksheetData = data.map(report => ({
          'Report ID': report._id,
          'Reported By': removeEmojis(getUsernameFromId(report.userId)),
          'Reason / Detection': removeEmojis((report.aiSummary && report.aiSummary.topDetection) || report.reason || 'N/A'),
          'Noise Level': report.noiseLevel?.toUpperCase() || 'N/A',
          'Status': report.status || 'N/A',
          'Location': removeEmojis(getLocationString(report.location)),
          'City': (report.location && report.location.address && report.location.address.city) || report.location_address_city || 'N/A',
          'Media Type': report.mediaType || 'N/A',
          'Files': (report.attachments && report.attachments.length) || 1,
          'Avg Decibel (dB)': (report.aiSummary && report.aiSummary.averageDecibel != null ? report.aiSummary.averageDecibel : report.ai_decibel != null ? report.ai_decibel : 'N/A'),
          'Max Decibel (dB)': (report.aiSummary && report.aiSummary.maxDecibel != null ? report.aiSummary.maxDecibel : 'N/A'),
          'Est. Distance (m)': (report.aiSummary && report.aiSummary.estimatedDistance != null ? report.aiSummary.estimatedDistance : report.ai_distance_meters != null ? report.ai_distance_meters : 'N/A'),
          'Distance Category': (report.aiSummary && report.aiSummary.distanceCategory) || report.ai_distance_category || 'N/A',
          'Reportable': ((report.aiSummary && report.aiSummary.reportableCount) || 0) > 0 ? 'Yes' : 'No',
          'Consecutive Days': report.consecutiveDays || 1,
          'Created At': formatDate(report.createdAt),
        }));
        fileName = `noise_reports_${period}_${new Date().toISOString().split('T')[0]}.xlsx`;
      } else {
        worksheetData = data.map(user => ({
          'User ID': user._id,
          'Username': removeEmojis(user.username || 'N/A'),
          'Email': user.email || 'N/A',
          'User Type': user.userType || 'user',
          'Verified': user.isVerified ? 'Yes' : 'No',
          'Created At': formatDate(user.createdAt),
          'Updated At': formatDate(user.updatedAt)
        }));
        fileName = `users_${period}_${new Date().toISOString().split('T')[0]}.xlsx`;
      }

      const worksheet = XLSX.utils.json_to_sheet(worksheetData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');

      // Auto-size columns
      const maxWidth = 30;
      const wscols = [];
      for (let i = 0; i < Object.keys(worksheetData[0] || {}).length; i++) {
        wscols.push({ wch: maxWidth });
      }
      worksheet['!cols'] = wscols;

      XLSX.writeFile(workbook, fileName);

    } catch (error) {
      console.error('Error exporting to Excel:', error);
      alert('Failed to export to Excel. Please try again.');
    } finally {
      setExportLoading(false);
    }
  };

  // Export to PDF
  const exportToPDF = () => {
    try {
      setExportLoading(true);

      // Create PDF document
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = doc.internal.pageSize.getWidth();

      // Add title
      doc.setFontSize(20);
      doc.setTextColor(62, 44, 35);
      doc.text('NOISEWATCH', pageWidth / 2, 15, { align: 'center' });

      doc.setFontSize(14);
      doc.setTextColor(211, 84, 0);
      const title = exportType === 'reports' ? 'Noise Reports Export' : 'Users Export';
      doc.text(title, pageWidth / 2, 22, { align: 'center' });

      // Add metadata
      doc.setFontSize(9);
      doc.setTextColor(93, 74, 54);
      doc.text(`Generated by: ${adminName}`, 14, 30);
      doc.text(`Date: ${new Date().toLocaleString()}`, 14, 35);
      doc.text(`Period: ${getPeriodLabel()}`, 14, 40);
      doc.text(`Total Records: ${totalCount}`, 14, 45);

      // Prepare table data
      let tableHeaders = [];
      let tableBody = [];

      if (exportType === 'reports') {
        tableHeaders = [['ID', 'Reported By', 'Detection', 'Level', 'Status', 'City', 'dB', 'Distance', 'Date']];

        tableBody = data.slice(0, 100).map(report => [
          report._id.slice(-6),
          getUsernameFromId(report.userId),
          ((report.aiSummary && report.aiSummary.topDetection) || report.reason || 'N/A').substring(0, 18),
          report.noiseLevel?.toUpperCase() || 'N/A',
          report.status || 'N/A',
          ((report.location && report.location.address && report.location.address.city) || report.location_address_city || getLocationString(report.location)).substring(0, 15),
          (report.aiSummary && report.aiSummary.averageDecibel != null ? report.aiSummary.averageDecibel : report.ai_decibel != null ? report.ai_decibel : '-'),
          ((report.aiSummary && report.aiSummary.distanceCategory) || report.ai_distance_category || '-').substring(0, 12),
          formatDateShort(report.createdAt)
        ]);
      } else {
        tableHeaders = [['Username', 'Email', 'Type', 'Verified', 'Joined']];

        tableBody = data.slice(0, 100).map(user => [
          user.username || 'N/A',
          (user.email || 'N/A').substring(0, 20),
          user.userType || 'user',
          user.isVerified ? 'Yes' : 'No',
          formatDateShort(user.createdAt)
        ]);
      }

      // Generate table using autoTable
      autoTable(doc, {
        head: tableHeaders,
        body: tableBody,
        startY: 50,
        theme: 'striped',
        headStyles: {
          fillColor: [211, 84, 0],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'center'
        },
        alternateRowStyles: {
          fillColor: [253, 245, 230]
        },
        styles: {
          fontSize: 7,
          cellPadding: 2,
          textColor: [62, 44, 35],
          lineColor: [211, 84, 0],
          lineWidth: 0.1
        },
        margin: { left: 10, right: 10 },
        didDrawPage: (data) => {
          // Add footer on each page
          const pageCount = doc.internal.getNumberOfPages();
          for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(7);
            doc.setTextColor(139, 115, 85);
            doc.text(
              `Generated by NOISEWATCH Export System - Page ${i} of ${pageCount}`,
              pageWidth / 2,
              doc.internal.pageSize.getHeight() - 8,
              { align: 'center' }
            );
          }
        }
      });

      // Save PDF
      const fileName = `${exportType}_${period}_${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(fileName);

      alert('PDF exported successfully!');

    } catch (error) {
      console.error('PDF Export Error:', error);
      alert(`Failed to export to PDF: ${error.message}`);
    } finally {
      setExportLoading(false);
    }
  };

  const handleExport = () => {
    if (!data || data.length === 0) {
      alert('No data to export');
      return;
    }

    if (exportFormat === 'excel') {
      exportToExcel();
    } else {
      exportToPDF();
    }
  };

  const openDrawer = () => setDrawerVisible(true);
  const closeDrawer = () => setDrawerVisible(false);


  const formatTime = (date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  const formatFullDate = (date) => {
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  return (
    <div className="export-reports-container">
{/* Header */}
<div className="export-reports-header">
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

      </div>
      <div className="header-title">
        <span className="material-icons header-title-icon">file_download</span>
        EXPORT REPORTS
      </div>
      <div className="header-subtitle">
        Export noise reports and user data | {formatFullDate(currentTime)}
      </div>
    </div>
  </div>
</div>

      {/* Main Content */}
      <div className="export-content">
        <div className="export-card">
          <div className="export-card-header">
            <h2 className="export-card-title">
              <span className="material-icons">download</span>
              Export Options
            </h2>
          </div>

          <div className="export-card-body">
            {/* Export Type Selector */}
            <div className="export-section">
              <label className="export-label">Data Type</label>
              <div className="export-type-buttons">
                <button
                  className={`export-type-button ${exportType === 'reports' ? 'active' : ''}`}
                  onClick={() => setExportType('reports')}
                >
                  <span className="material-icons">description</span>
                  <span>Noise Reports</span>
                </button>
                <button
                  className={`export-type-button ${exportType === 'users' ? 'active' : ''}`}
                  onClick={() => setExportType('users')}
                >
                  <span className="material-icons">people</span>
                  <span>Users</span>
                </button>
              </div>
            </div>

            {/* Period Selector */}
            <div className="export-section">
              <label className="export-label">Time Period</label>
              <div className="period-buttons">
                {periods.map((p) => (
                  <button
                    key={p.id}
                    className={`period-button ${period === p.id ? 'active' : ''}`}
                    onClick={() => handlePeriodChange(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom Date Range */}
              {showCustomDate && (
                <div className="custom-date-range">
                  <div className="date-input-group">
                    <label>Start Date</label>
                    <input
                      type="datetime-local"
                      value={customDateRange.start.toISOString().slice(0, 16)}
                      onChange={(e) => handleCustomDateChange('start', e.target.value)}
                      className="date-input"
                    />
                  </div>
                  <div className="date-input-group">
                    <label>End Date</label>
                    <input
                      type="datetime-local"
                      value={customDateRange.end.toISOString().slice(0, 16)}
                      onChange={(e) => handleCustomDateChange('end', e.target.value)}
                      className="date-input"
                    />
                  </div>
                  <button
                    className="apply-filter-button"
                    onClick={applyCustomFilter}
                    disabled={loading}
                  >
                    <span className="material-icons">filter_alt</span>
                    Apply Filter
                  </button>
                </div>
              )}
            </div>

            {/* Export Format Selector */}
            <div className="export-section">
              <label className="export-label">Export Format</label>
              <div className="format-buttons">
                <button
                  className={`format-button ${exportFormat === 'pdf' ? 'active' : ''}`}
                  onClick={() => setExportFormat('pdf')}
                >
                  <span className="format-icon">📄</span>
                  <span>PDF</span>
                </button>
                <button
                  className={`format-button ${exportFormat === 'excel' ? 'active' : ''}`}
                  onClick={() => setExportFormat('excel')}
                >
                  <span className="format-icon">📊</span>
                  <span>Excel</span>
                </button>
              </div>
            </div>

            {/* Export Button */}
            <div className="export-action">
              <button
                className="export-button"
                onClick={handleExport}
                disabled={exportLoading || loading || !data || data.length === 0}
              >
                {exportLoading ? (
                  <>
                    <div className="loading-spinner small"></div>
                    <span>Exporting...</span>
                  </>
                ) : (
                  <>
                    <span className="material-icons">download</span>
                    <span>Export {exportType === 'reports' ? 'Reports' : 'Users'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Preview Card */}
        <div className="preview-card">
          <div className="preview-card-header">
            <h2 className="preview-card-title">
              <span className="material-icons">preview</span>
              Data Preview
            </h2>
            <div className="preview-stats">
              <span className="preview-count">{totalCount} total records</span>
              <span className="preview-period">{getPeriodLabel()}</span>
            </div>
          </div>

          <div className="preview-card-body">
            {loading ? (
              <div className="preview-loading">
                <div className="loading-spinner"></div>
                <p>Loading data...</p>
              </div>
            ) : fetchError ? (
              <div className="preview-error">
                <span className="material-icons">error</span>
                <p>{fetchError}</p>
              </div>
            ) : previewData.length === 0 ? (
              <div className="preview-empty">
                <span className="material-icons">info</span>
                <h3>No Data Found</h3>
                <p>No records available for the selected period</p>
              </div>
            ) : (
              <>
                <div className="preview-table-container">
                  <table className="preview-table">
                    <thead>
                      <tr>
                        {exportType === 'reports' ? (
                          <>
                            <th>ID</th>
                            <th>Reported By</th>
                            <th>Detection</th>
                            <th>Noise Level</th>
                            <th>Status</th>
                            <th>City</th>
                            <th>dB</th>
                            <th>Distance</th>
                            <th>Date</th>
                          </>
                        ) : (
                          <>
                            <th>Username</th>
                            <th>Email</th>
                            <th>Type</th>
                            <th>Verified</th>
                            <th>Joined</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.map((item, index) => (
                        <tr key={item._id || index}>
                          {exportType === 'reports' ? (
                            <>
                              <td>{item._id?.slice(-6) || 'N/A'}</td>
                              <td>{getUsernameFromId(item.userId)}</td>
                              <td>{(item.aiSummary && item.aiSummary.topDetection) || item.reason || 'N/A'}</td>
                              <td><span className={`noise-badge ${item.noiseLevel || 'unknown'}`}>{item.noiseLevel?.toUpperCase() || 'N/A'}</span></td>
                              <td><span className={`status-badge ${item.status || 'pending'}`}>{item.status || 'pending'}</span></td>
                              <td>{(item.location && item.location.address && item.location.address.city) || item.location_address_city || getLocationString(item.location).substring(0, 15)}</td>
                              <td>{(item.aiSummary && item.aiSummary.averageDecibel != null ? item.aiSummary.averageDecibel : item.ai_decibel != null ? item.ai_decibel : '-')}</td>
                              <td>{(item.aiSummary && item.aiSummary.distanceCategory) || item.ai_distance_category || '-'}</td>
                              <td>{formatDateShort(item.createdAt)}</td>
                            </>
                          ) : (
                            <>
                              <td>{item.username || 'N/A'}</td>
                              <td>{item.email || 'N/A'}</td>
                              <td>
                                <span className={`user-type-badge ${item.userType || 'user'}`}>
                                  {item.userType || 'user'}
                                </span>
                              </td>
                              <td>
                                <span className={`verified-badge ${item.isVerified ? 'verified' : 'unverified'}`}>
                                  {item.isVerified ? 'Yes' : 'No'}
                                </span>
                              </td>
                              <td>{formatDateShort(item.createdAt)}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {previewData.length < totalCount && (
                  <div className="preview-footer">
                    <p>Showing {previewData.length} of {totalCount} records</p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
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

export default Export;