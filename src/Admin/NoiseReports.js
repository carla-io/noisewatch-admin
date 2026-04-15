import React, { useState, useEffect, useRef } from 'react';
import './NoiseReports.css';
import CustomDrawer from './CustomDrawer';
import { useNavigate } from 'react-router-dom';
import API_BASE_URL from '../utils/api';

const NoiseReports = ({ navigation }) => {
  const navigate = useNavigate();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [reports, setReports] = useState([]);
  const [fetchError, setFetchError] = useState(null);
  const [filteredReports, setFilteredReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedReport, setExpandedReport] = useState(null);
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [playingAudio, setPlayingAudio] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusModalVisible, setStatusModalVisible] = useState(false);

  // AI Forensic Analysis modal
  const [aiModalVisible, setAiModalVisible]   = useState(false);
  const [aiModalData, setAiModalData]         = useState(null);
  const openAiModal = (aiResult) => { setAiModalData(aiResult); setAiModalVisible(true); };
  
  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [availableMonths, setAvailableMonths] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  
  const audioRef = useRef(new Audio());
  const videoRefs = useRef({});
  const [audioProgress, setAudioProgress] = useState({});
  const [audioDuration, setAudioDuration] = useState({});
  const [videoLoading, setVideoLoading] = useState({});
  const [fullscreenVideo, setFullscreenVideo] = useState(null);
  const searchInputRef = useRef(null);

  // API endpoint - use the deployed backend
  // ✅ ADD THIS AUTHENTICATION CHECK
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

 // Main useEffect for fetching reports and setting up audio
useEffect(() => {
  fetchReports();
  
  // Set up audio event listeners
  const audio = audioRef.current;
  audio.preload = 'metadata';
  audio.crossOrigin = 'anonymous';

  const handleTimeUpdate = () => {
    if (playingAudio) {
      setAudioProgress(prev => ({
        ...prev,
        [playingAudio]: audio.currentTime
      }));
    }
  };

  const handleLoadedMetadata = () => {
    if (playingAudio) {
      setAudioDuration(prev => ({
        ...prev,
        [playingAudio]: audio.duration
      }));
    }
  };

  const handleEnded = () => {
    setPlayingAudio(null);
    if (playingAudio) {
      setAudioProgress(prev => ({
        ...prev,
        [playingAudio]: 0
      }));
    }
  };

  const handleError = (e) => {
    console.error('Audio error:', e);
    console.error('Audio error details:', audio.error);
    setPlayingAudio(null);
  };

  audio.addEventListener('timeupdate', handleTimeUpdate);
  audio.addEventListener('loadedmetadata', handleLoadedMetadata);
  audio.addEventListener('ended', handleEnded);
  audio.addEventListener('error', handleError);

  // ✅ FIX: Copy videoRefs.current to a variable inside the effect
  const currentVideoRefs = { ...videoRefs.current };

  return () => {
    audio.pause();
    audio.src = '';
    audio.removeEventListener('timeupdate', handleTimeUpdate);
    audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
    audio.removeEventListener('ended', handleEnded);
    audio.removeEventListener('error', handleError);
    
    // ✅ FIX: Use the copied variable in cleanup
    Object.values(currentVideoRefs).forEach(video => {
      if (video) {
        video.pause();
        video.src = '';
      }
    });
  };
// eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

  // Focus search input when shown
  useEffect(() => {
    if (showSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [showSearch]);

  // Apply filters whenever search query, month filter, or reports change
  useEffect(() => {
    applyFilters();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, selectedMonth, reports, selectedFilter]);

  // Handle fullscreen change
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setFullscreenVideo(null);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const fetchReports = async () => {
    try {
      setLoading(true);
      console.log('📡 Fetching reports from API...');
      
      // Add token to request
      const token = localStorage.getItem('userToken');
      
      const response = await fetch(`${API_BASE_URL}/reports/get-report`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.status === 401) {
        // Unauthorized - redirect to login
        localStorage.removeItem('userToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('isAuthenticated');
        localStorage.removeItem('userId');
        localStorage.removeItem('userType');
        navigate('/login', { replace: true });
        return;
      }
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      console.log(`✅ Loaded ${data.length} reports`);
      
      const transformed = data.map(r => ({
        ...r,
        audioUri: r.mediaType === 'audio' ? r.mediaUrl : null,
        videoUri: r.mediaType === 'video' ? r.mediaUrl : null,
        noiseLevel: r.noiseLevel || 'green',
        consecutiveDays: r.consecutiveDays || 1,
        status: r.status || 'pending',
        id: r._id || r.id,
        // AI enriched fields
        topDetection: r.topDetection || (r.aiSummary && r.aiSummary.topDetection) || r.reason,
        averageDecibel: r.averageDecibel != null ? r.averageDecibel : (r.aiSummary && r.aiSummary.averageDecibel != null ? r.aiSummary.averageDecibel : r.ai_decibel != null ? r.ai_decibel : null),
        estimatedDistance: r.estimatedDistance != null ? r.estimatedDistance : (r.aiSummary && r.aiSummary.estimatedDistance != null ? r.aiSummary.estimatedDistance : r.ai_distance_meters != null ? r.ai_distance_meters : null),
        distanceCategory: r.distanceCategory || (r.aiSummary && r.aiSummary.distanceCategory) || r.ai_distance_category || null,
        isReportable: r.isReportable != null ? r.isReportable : ((r.aiSummary && r.aiSummary.reportableCount) || 0) > 0,
        fileCount: r.fileCount || (r.attachments && r.attachments.length) || 1,
        city: r.city || (r.location && r.location.address && r.location.address.city) || r.location_address_city || null,
      }));
      
      setReports(transformed);
      setFilteredReports(transformed);
      
      // Extract unique months from reports
      extractAvailableMonths(transformed);
      
      // Log media information for debugging
      const audioReports = transformed.filter(r => r.mediaType === 'audio');
      const videoReports = transformed.filter(r => r.mediaType === 'video');
      console.log(`🎵 Audio reports: ${audioReports.length}`);
      console.log(`🎬 Video reports: ${videoReports.length}`);
      
    } catch (error) {
      console.error('Error fetching reports:', error);
      setFetchError(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Extract available months from reports
  const extractAvailableMonths = (reportsData) => {
    const monthsMap = new Map();
    
    reportsData.forEach(report => {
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
    
    setAvailableMonths(monthArray);
  };

  // Apply all filters (search, month, category)
  const applyFilters = () => {
    let filtered = [...reports];

    // Apply category filter
    if (selectedFilter !== 'All') {
      filtered = filtered.filter(r => r.reason?.includes(selectedFilter) || r.reason === selectedFilter);
    }

    // Apply month filter
    if (selectedMonth !== 'all') {
      filtered = filtered.filter(report => {
        if (!report.createdAt) return false;
        const date = new Date(report.createdAt);
        const year = date.getFullYear();
        const month = date.getMonth();
        const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
        return monthKey === selectedMonth;
      });
    }

    // Helper function to safely get string from location for searching
    const getLocationSearchString = (location) => {
      if (!location) return '';
      
      if (typeof location === 'string') return location.toLowerCase();
      
      if (typeof location === 'object') {
        const parts = [];
        
        if (location.address && typeof location.address === 'string') {
          parts.push(location.address);
        }
        
        if (location.formattedAddress && typeof location.formattedAddress === 'string') {
          parts.push(location.formattedAddress);
        }
        
        if (location.name && typeof location.name === 'string') {
          parts.push(location.name);
        }
        
        if (location.city && typeof location.city === 'string') {
          parts.push(location.city);
        }
        
        if (location.street && typeof location.street === 'string') {
          parts.push(location.street);
        }
        
        if (location.region && typeof location.region === 'string') {
          parts.push(location.region);
        }
        
        return parts.join(' ').toLowerCase();
      }
      
      return '';
    };

    // Apply search query
    if (searchQuery.trim() !== '') {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(report => {
        if (report.reason && report.reason.toLowerCase().includes(query)) return true;
        if (report.comment && report.comment.toLowerCase().includes(query)) return true;
        if (report.status && report.status.toLowerCase().includes(query)) return true;
        if (report._id && report._id.toLowerCase().includes(query)) return true;
        const locationString = getLocationSearchString(report.location);
        if (locationString.includes(query)) return true;
        return false;
      });
    }

    setFilteredReports(filtered);
  };

  // Clear search
  const clearSearch = () => {
    setSearchQuery('');
    setShowSearch(false);
  };

  // Toggle month picker
  const toggleMonthPicker = () => {
    setShowMonthPicker(!showMonthPicker);
    if (showSearch) setShowSearch(false);
  };

  // Select month
  const selectMonth = (monthKey) => {
    setSelectedMonth(monthKey);
    setShowMonthPicker(false);
  };

  // Clear month filter
  const clearMonthFilter = () => {
    setSelectedMonth('all');
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchReports();
    setRefreshing(false);
  };

  const updateReportStatus = async () => {
    if (!selectedReport || !selectedStatus) {
      alert('Please select a response');
      return;
    }
    try {
      setUpdatingStatus(true);
      const token = localStorage.getItem('userToken');
      
      const response = await fetch(`${API_BASE_URL}/reports/update-status/${selectedReport._id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: selectedStatus }),
      });
      
      if (response.ok) {
        alert('Report status updated successfully');
        setStatusModalVisible(false);
        setSelectedReport(null);
        setSelectedStatus(null);
        await fetchReports();
      } else {
        const error = await response.json();
        alert(error.message || 'Failed to update status');
      }
    } catch (error) {
      console.error('Error updating status:', error);
      alert('Could not update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const getAvailableResponses = (report) => {
    const { noiseLevel, consecutiveDays } = report;
    const responses = [];

    if (noiseLevel === "critical") {
      responses.push({ status: 'action_required', text: "CRITICAL noise level detected. A barangay officer has been immediately dispatched to address this situation.", label: 'Action Required', icon: 'crisis_alert' });
      responses.push({ status: 'monitoring', text: "Critical noise report received. Barangay is actively monitoring and coordinating response.", label: 'Monitoring', icon: 'visibility' });
      responses.push({ status: 'resolved', text: "Critical noise complaint has been resolved. Appropriate action has been taken by the barangay.", label: 'Resolved', icon: 'check_circle' });
    } else if (noiseLevel === "red") {
      responses.push({
        status: 'monitoring',
        text: `We have received your report. The barangay is monitoring this location. Progress: Day ${consecutiveDays} of 3 consecutive reports for RED noise.`,
        label: 'Monitoring',
        icon: 'visibility'
      });
      if (consecutiveDays >= 3) {
        responses.push({
          status: 'action_required',
          text: "The noise at this location has been reported for 3 consecutive days. A barangay officer has been assigned to take action. You will be updated once resolved.",
          label: 'Action Required',
          icon: 'warning'
        });
      }
      responses.push({
        status: 'resolved',
        text: "Your noise complaint has been resolved. Appropriate action has been taken by the barangay.",
        label: 'Resolved',
        icon: 'check_circle'
      });
    } else if (noiseLevel === "yellow") {
      responses.push({
        status: 'monitoring',
        text: `Your report has been recorded. The barangay will continue monitoring. Progress: Day ${consecutiveDays} of 5 consecutive reports for YELLOW noise.`,
        label: 'Monitoring',
        icon: 'visibility'
      });
      if (consecutiveDays >= 5) {
        responses.push({
          status: 'action_required',
          text: "The noise has been reported for 5 consecutive days. A barangay officer will take action. You will be updated once resolved.",
          label: 'Action Required',
          icon: 'warning'
        });
      }
      responses.push({
        status: 'resolved',
        text: "Your noise complaint has been resolved. The barangay has addressed the issue.",
        label: 'Resolved',
        icon: 'check_circle'
      });
    } else if (noiseLevel === "green") {
      responses.push({
        status: 'monitoring',
        text: "Your report has been received. This minor noise is under observation. The barangay advises communicating with neighbors to resolve minor disturbances.",
        label: 'Monitoring',
        icon: 'visibility'
      });
      responses.push({
        status: 'resolved',
        text: "Advice has been provided regarding your noise report. The matter is now closed.",
        label: 'Resolved',
        icon: 'check_circle'
      });
    }

    return responses;
  };

  const openStatusModal = (report) => {
    setSelectedReport(report);
    setSelectedStatus(report.status || null);
    setStatusModalVisible(true);
  };

  const getCurrentResponse = (report) => {
    if (!report.status || report.status === 'pending') {
      return "No response sent yet. Click to select a response.";
    }
    const responses = getAvailableResponses(report);
    const current = responses.find(r => r.status === report.status);
    return current ? current.text : "Response sent.";
  };

const playAudio = async (audioUri, reportId) => {
  try {
    console.log('🎵 Attempting to play audio for report:', reportId);
    console.log('🔗 Original Cloudinary URL:', audioUri);
    
    // If clicking the same audio that's playing, pause it
    if (playingAudio === reportId && audioRef.current) {
      console.log('⏸️ Pausing current audio');
      audioRef.current.pause();
      setPlayingAudio(null);
      return;
    }
    
    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      // Remove all event listeners
      audioRef.current.onerror = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onended = null;
    }

    // Process Cloudinary URL
    let processedUrl = audioUri;
    
    // If URL doesn't end with .mp3, add it
    if (!processedUrl.match(/\.(mp3|wav|ogg|m4a)$/i)) {
      processedUrl = processedUrl.replace(/(\.[^.]+)?$/, '.mp3');
    }
    
    // If Cloudinary URL doesn't have /video/upload/, replace with it
    if (processedUrl.includes('cloudinary.com') && !processedUrl.includes('/video/upload/')) {
      processedUrl = processedUrl.replace(/\/(image|raw)\/upload\//, '/video/upload/');
    }
    
    console.log('🔗 Processed URL:', processedUrl);

    // Create new audio element
    const newAudio = new Audio();
    audioRef.current = newAudio;
    
    // Flag to prevent multiple error handlers
    let isAlternativeTried = false;
    
    // Set up event listeners BEFORE setting src
    const handleError = (e) => {
      console.error('❌ Audio error event:', e);
      console.error('Audio error code:', newAudio.error?.code);
      console.error('Audio error message:', newAudio.error?.message);
      console.error('Failed URL:', newAudio.src);
      
      // If already tried alternative, don't try again
      if (isAlternativeTried) {
        let errorMsg = 'Could not play audio. ';
        switch(newAudio.error?.code) {
          case 1: errorMsg += 'Loading was aborted.'; break;
          case 2: errorMsg += 'Network error.'; break;
          case 3: errorMsg += 'Decoding failed.'; break;
          case 4: errorMsg += 'Format not supported.'; break;
          default: errorMsg += 'Unknown error.';
        }
        alert(errorMsg);
        setPlayingAudio(null);
        return;
      }
      
      // Try alternative format
      isAlternativeTried = true;
      
      // Try different formats based on original URL
      let altUrl = newAudio.src;
      if (altUrl.includes('.mp3')) {
        altUrl = altUrl.replace('.mp3', '.wav');
      } else if (altUrl.includes('.wav')) {
        altUrl = altUrl.replace('.wav', '.ogg');
      } else if (altUrl.includes('.ogg')) {
        altUrl = altUrl.replace('.ogg', '.m4a');
      } else {
        altUrl = altUrl.replace(/\.[^/.]+$/, '') + '.mp3';
      }
      
      console.log('🔄 Trying alternative URL:', altUrl);
      
      // Remove error handler temporarily to avoid loop
      newAudio.onerror = null;
      
      // Set new source
      newAudio.src = altUrl;
      newAudio.load();
      
      // Re-attach error handler
      setTimeout(() => {
        newAudio.onerror = handleError;
      }, 100);
    };

    newAudio.onerror = handleError;

    newAudio.onloadedmetadata = () => {
      console.log('✅ Audio metadata loaded, duration:', newAudio.duration);
      setAudioDuration(prev => ({
        ...prev,
        [reportId]: newAudio.duration
      }));
    };

    newAudio.ontimeupdate = () => {
      setAudioProgress(prev => ({
        ...prev,
        [reportId]: newAudio.currentTime
      }));
    };

    newAudio.onended = () => {
      console.log('⏹️ Audio ended');
      setPlayingAudio(null);
      setAudioProgress(prev => ({
        ...prev,
        [reportId]: 0
      }));
    };

    // Set audio properties
    newAudio.crossOrigin = 'anonymous';
    newAudio.preload = 'metadata';
    
    // Set the source
    newAudio.src = processedUrl;
    
    console.log('🔧 Audio element setup complete, attempting to load...');
    
    // Load and play
    try {
      await newAudio.load();
      console.log('✅ Audio loaded successfully');
      
      await newAudio.play();
      console.log('✅ Audio playing successfully');
      setPlayingAudio(reportId);
      
    } catch (playError) {
      console.error('❌ Play error:', playError);
      
      if (playError.name === 'NotSupportedError') {
        // Try alternative format
        if (!isAlternativeTried) {
          isAlternativeTried = true;
          const altUrl = processedUrl.replace('.mp3', '.wav');
          console.log('🔄 Trying alternative URL:', altUrl);
          newAudio.src = altUrl;
          try {
            await newAudio.load();
            await newAudio.play();
            setPlayingAudio(reportId);
            return;
          } catch (altError) {
            console.error('❌ Alternative also failed:', altError);
          }
        }
        
        alert('Audio format not supported by your browser. The file may need to be re-encoded.');
      } else if (playError.name === 'NotAllowedError') {
        alert('Autoplay was blocked. Please click play again.');
      } else {
        alert('Could not play audio: ' + playError.message);
      }
      setPlayingAudio(null);
    }
  } catch (error) {
    console.error('❌ Error in playAudio function:', error);
    alert('Could not play audio. Please check console for details.');
    setPlayingAudio(null);
  }
};
  const handleAudioProgress = (reportId, value) => {
    const audio = audioRef.current;
    const duration = audioDuration[reportId] || 0;
    
    if (duration > 0 && audio && playingAudio === reportId) {
      const newTime = (value / 100) * duration;
      audio.currentTime = newTime;
      setAudioProgress(prev => ({
        ...prev,
        [reportId]: newTime
      }));
    }
  };

  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleVideoLoad = (reportId) => {
    setVideoLoading(prev => ({
      ...prev,
      [reportId]: true
    }));
  };

  const handleVideoLoaded = (reportId) => {
    setVideoLoading(prev => ({
      ...prev,
      [reportId]: false
    }));
  };

  const handleVideoError = (reportId) => {
    setVideoLoading(prev => ({
      ...prev,
      [reportId]: false
    }));
    alert('Could not load video. Please check the video URL.');
  };

  const toggleFullscreen = async (reportId) => {
    const videoElement = videoRefs.current[reportId];
    if (!videoElement) return;

    try {
      if (!document.fullscreenElement) {
        await videoElement.requestFullscreen();
        setFullscreenVideo(reportId);
      } else {
        await document.exitFullscreen();
        setFullscreenVideo(null);
      }
    } catch (error) {
      console.error('Fullscreen error:', error);
      if (!document.fullscreenElement) {
        videoElement.classList.add('fullscreen');
        setFullscreenVideo(reportId);
      } else {
        videoElement.classList.remove('fullscreen');
        setFullscreenVideo(null);
      }
    }
  };

  const getReasonIcon = (reason) => {
    if (!reason) return '📢';
    if (reason.includes('Music')) return '🔊';
    if (reason.includes('Vehicle')) return '🚗';
    if (reason.includes('Construction')) return '🔨';
    if (reason.includes('Party')) return '🎉';
    if (reason.includes('Animal')) return '🐕';
    if (reason.includes('Industrial')) return '🏭';
    if (reason.includes('Shouting')) return '🗣️';
    return '📢';
  };

  const getNoiseLevelColor = (level) => ({ critical: '#9C27B0', red: '#F44336', yellow: '#FFC107', green: '#4CAF50' }[level] || '#f6f6f6');
  const getNoiseLevelBg = (level) => ({ critical: '#F3E5F5', red: '#FFEBEE', yellow: '#FFF9C4', green: '#E8F5E9' }[level] || '#F5F5F5');
  const getNoiseLevelLabel = (level) => ({ critical: 'Critical', red: 'High', yellow: 'Medium', green: 'Low' }[level] || 'Unknown');
  const getStatusColor = (status) => ({ 
    pending: '#f8eaea', 
    action_required: '#F44336', 
    monitoring: '#FFC107', 
    resolved: '#4CAF50' 
  }[status] || '#f3ebeb');
  
  const getStatusLabel = (status) => ({ 
    pending: 'Pending Review', 
    action_required: 'Action Required', 
    monitoring: 'Monitoring', 
    resolved: 'Resolved' 
  }[status] || 'Pending');

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMins = Math.floor((now - date) / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const openDrawer = () => {
    setDrawerVisible(true);
  };

  const closeDrawer = () => {
    setDrawerVisible(false);
  };

  const openMap = (latitude, longitude) => {
    const url = `https://www.google.com/maps?q=${latitude},${longitude}`;
    if (window.confirm('Would you like to view this location in Google Maps?')) {
      window.open(url, '_blank');
    }
  };

  // Test audio with known working URL
    // eslint-disable-next-line no-unused-vars
  const testAudio = () => {
    const testUrl = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';
    playAudio(testUrl, 'test');
  };

  // Debug function to check Cloudinary URL
  // eslint-disable-next-line no-unused-vars
  const debugMediaUrl = (url) => {
    console.log('🔍 Debugging URL:', url);
    console.log('URL Type:', typeof url);
    console.log('URL Length:', url?.length);
    if (url?.includes('cloudinary.com')) {
      console.log('☁️ Cloudinary URL detected');
      const parts = url.split('/');
      console.log('Domain:', parts[2]);
      console.log('Resource type:', parts[5]);
      console.log('File path:', parts.slice(6).join('/'));
    }
  };

  // Transform Cloudinary URLs for audio
  const transformAudioUrl = (url) => {
    if (!url) return url;
    
    if (url.includes('cloudinary.com')) {
      const urlObj = new URL(url);
      urlObj.protocol = 'https:';
      return urlObj.toString();
    }
    
    return url;
  };

  // Render a single audio player
  const renderAudioPlayer = (audioUrl, playerKey, label, aiData) => {
    const currentTime = audioProgress[playerKey] || 0;
    const duration = audioDuration[playerKey] || 0;
    const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
    const url = transformAudioUrl(audioUrl);
    return (
      <div className="media-player-container" key={playerKey}>
        <div className="media-player-header">
          <div className="media-type-badge"><span className="material-icons">audiotrack</span><span>{label || 'AUDIO'}</span></div>
          {aiData && aiData.decibel && <span className="media-ai-chip decibel">🔊 {aiData.decibel} dB</span>}
          {aiData && aiData.distance && aiData.distance.category && <span className="media-ai-chip distance">📏 {aiData.distance.category}</span>}
          {aiData && aiData.is_reportable && <span className="media-ai-chip reportable">⚡ Reportable</span>}
        </div>
        <div className="audio-player">
          <div className="audio-controls">
            <button className="play-pause-button" onClick={(e) => { e.stopPropagation(); playAudio(url, playerKey); }} disabled={!url}>
              <span className="material-icons">{playingAudio === playerKey ? 'pause' : 'play_arrow'}</span>
            </button>
            <div className="progress-container">
              <div className="time-display"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div>
              <input type="range" min="0" max="100" value={progressPercent} onChange={(e) => handleAudioProgress(playerKey, parseFloat(e.target.value))} className="progress-bar" disabled={!url || playingAudio !== playerKey} />
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render a single video player
  const renderVideoPlayer = (videoUrl, playerKey, label, aiData) => {
    const isFullscreen = fullscreenVideo === playerKey;
    return (
      <div className="media-player-container" key={playerKey}>
        <div className="media-player-header">
          <div className="media-type-badge"><span className="material-icons">videocam</span><span>{label || 'VIDEO'}</span></div>
          {aiData && aiData.decibel && <span className="media-ai-chip decibel">🔊 {aiData.decibel} dB</span>}
          {aiData && aiData.distance && aiData.distance.category && <span className="media-ai-chip distance">📏 {aiData.distance.category}</span>}
          {aiData && aiData.is_reportable && <span className="media-ai-chip reportable">⚡ Reportable</span>}
          <button className="fullscreen-button" onClick={(e) => { e.stopPropagation(); toggleFullscreen(playerKey); }} title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
            <span className="material-icons">{isFullscreen ? 'fullscreen_exit' : 'fullscreen'}</span>
          </button>
        </div>
        <div className={`video-player ${isFullscreen ? 'video-fullscreen' : ''}`}>
          {videoLoading[playerKey] && <div className="media-loading"><div className="loading-spinner"></div><span>Loading video...</span></div>}
          <video ref={el => videoRefs.current[playerKey] = el} src={videoUrl} className={`video-element ${isFullscreen ? 'video-element-fullscreen' : ''}`} controls preload="metadata" crossOrigin="anonymous" onLoadStart={() => handleVideoLoad(playerKey)} onLoadedData={() => handleVideoLoaded(playerKey)} onCanPlay={() => handleVideoLoaded(playerKey)} onError={() => handleVideoError(playerKey)} />
        </div>
      </div>
    );
  };

  // Render media — supports multi-file attachments AND single mediaUrl fallback
  const renderMediaSection = (report) => {
    if (report.attachments && report.attachments.length > 0) {
      return (
        <div className="detail-section">
          <div className="detail-header">
            <span className="material-icons">perm_media</span>
            <div className="detail-label">Media Files <span className="files-analyzed-badge" style={{ marginLeft: 8 }}>{report.attachments.length} file{report.attachments.length > 1 ? 's' : ''}</span></div>
          </div>
          {report.attachments.map((att, idx) => {
            const playerKey = `${report._id}_${idx}`;
            const label = att.fileName ? `${idx + 1}. ${att.fileName}` : `File ${idx + 1}`;
            const aiData = report.aiResults && (report.aiResults.find(r => r.fileIndex === idx) || report.aiResults[idx]);
            if (att.type === 'audio') return renderAudioPlayer(att.url, playerKey, label, aiData);
            if (att.type === 'video') return renderVideoPlayer(att.url, playerKey, label, aiData);
            return null;
          })}
        </div>
      );
    }
    if (!report.mediaUrl || !report.mediaType) return null;
    if (report.mediaType === 'audio') return (
      <div className="detail-section">
        <div className="detail-header"><span className="material-icons">audiotrack</span><div className="detail-label">Audio Recording</div></div>
        {renderAudioPlayer(report.mediaUrl, report._id, 'AUDIO', null)}
      </div>
    );
    if (report.mediaType === 'video') return (
      <div className="detail-section">
        <div className="detail-header"><span className="material-icons">videocam</span><div className="detail-label">Video Recording</div></div>
        {renderVideoPlayer(report.mediaUrl, report._id, 'VIDEO', null)}
      </div>
    );
    return null;
  };

  const filters = ['All', 'Music', 'Vehicle', 'Construction', 'Party', 'Animal'];

  // Get current month label for display
  const getCurrentMonthLabel = () => {
    if (selectedMonth === 'all') return 'All Months';
    const month = availableMonths.find(m => m.key === selectedMonth);
    return month ? month.label : 'All Months';
  };

  return (
    <div className="admin-reports-container">

      {/* Error Banner */}
      {fetchError && (
        <div style={{
          backgroundColor: '#FFEBEE', color: '#C62828', padding: '12px 20px',
          display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px'
        }}>
          <span className="material-icons" style={{ fontSize: '18px' }}>error</span>
          {fetchError}
        </div>
      )}

     {/* Header */}
<div className="admin-reports-header">
  <div className="header-gradient">
    <div className="header-content">
      <div className="header-top">
        <button onClick={openDrawer} className="header-button">
          <span className="material-icons">menu</span>
        </button>
        <div className="header-actions">
          <button 
            onClick={() => setShowSearch(!showSearch)} 
            className={`header-icon-button ${showSearch ? 'active' : ''}`}
            title="Search reports"
          >
            <span className="material-icons">search</span>
          </button>
          <button 
            onClick={toggleMonthPicker} 
            className={`header-icon-button ${showMonthPicker ? 'active' : ''}`}
            title="Filter by month"
          >
            <span className="material-icons">calendar_today</span>
          </button>
          <button onClick={onRefresh} className="header-icon-button" disabled={refreshing}>
            <span className="material-icons">refresh</span>
          </button>
        </div>
      </div>
      <div className="header-title">
        <span className="material-icons header-title-icon">analytics</span>
        NOISE REPORTS
      </div>
      <div className="header-subtitle">
        {filteredReports.length} REPORTS
      </div>
    </div>
  </div>
</div>

      {/* Search Bar */}
      {showSearch && (
        <div className="search-container">
          <div className="search-wrapper">
            <span className="material-icons search-icon">search</span>
            <input
              ref={searchInputRef}
              type="text"
              className="search-input"
              placeholder="Search by reason, comment, status, ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="search-clear" onClick={clearSearch}>
                <span className="material-icons">close</span>
              </button>
            )}
          </div>
          <div className="search-hint">
            {searchQuery && (
              <span>Found {filteredReports.length} results</span>
            )}
          </div>
        </div>
      )}

      {/* Month Picker Dropdown */}
      {showMonthPicker && (
        <div className="month-picker-container">
          <div className="month-picker-header">
            <span className="material-icons">calendar_today</span>
            <span>Select Month</span>
            <button className="month-picker-close" onClick={() => setShowMonthPicker(false)}>
              <span className="material-icons">close</span>
            </button>
          </div>
          <div className="month-picker-content">
            <button
              className={`month-option ${selectedMonth === 'all' ? 'month-option-selected' : ''}`}
              onClick={() => selectMonth('all')}
            >
              <span className="material-icons">view_list</span>
              <span>All Months</span>
              {selectedMonth === 'all' && <span className="material-icons check-icon">check</span>}
            </button>
            
            {availableMonths.map((month) => (
              <button
                key={month.key}
                className={`month-option ${selectedMonth === month.key ? 'month-option-selected' : ''}`}
                onClick={() => selectMonth(month.key)}
              >
                <span className="material-icons">calendar_month</span>
                <span>{month.label}</span>
                {selectedMonth === month.key && <span className="material-icons check-icon">check</span>}
              </button>
            ))}
          </div>
          {selectedMonth !== 'all' && (
            <div className="month-picker-footer">
              <button className="clear-month-filter" onClick={clearMonthFilter}>
                <span className="material-icons">clear</span>
                <span>Clear Filter</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filter Pills */}
      <div className="filter-container">
        <div className="filter-content">
          {filters.map((filter) => (
            <button
              key={filter}
              className={`filter-pill ${selectedFilter === filter ? 'filter-pill-active' : ''}`}
              onClick={() => setSelectedFilter(filter)}
            >
              <span className={`filter-pill-text ${selectedFilter === filter ? 'filter-pill-text-active' : ''}`}>
                {filter}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="admin-reports-content">
        {loading ? (
          <div className="loading-container">
            <div className="loading-spinner large"></div>
            <div className="loading-text">Loading reports...</div>
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="empty-container">
            <span className="material-icons empty-icon">description</span>
            <div className="empty-text">No reports found</div>
            <div className="empty-subtext">
              {searchQuery 
                ? `No results for "${searchQuery}"` 
                : selectedMonth !== 'all'
                ? `No reports in ${getCurrentMonthLabel()}`
                : selectedFilter !== 'All' 
                ? `No ${selectedFilter} reports available` 
                : 'Reports will appear here when submitted'}
            </div>
            {(searchQuery || selectedMonth !== 'all') && (
              <button 
                className="clear-all-filters"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedMonth('all');
                }}
              >
                <span className="material-icons">refresh</span>
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="reports-list-container">
            {filteredReports.map((report) => (
              <div
                key={report._id}
                className={`report-card ${expandedReport === report._id ? 'report-card-expanded' : ''}`}
                onClick={() => setExpandedReport(expandedReport === report._id ? null : report._id)}
              >
                <div className="report-header">
                  <div className="report-header-left">
                    <div className="report-icon">
                      {getReasonIcon(report.topDetection || report.reason)}
                      {report.fileCount > 1 && <span className="file-count-badge">{report.fileCount}</span>}
                      {report.mediaType === 'audio' && report.fileCount <= 1 && ' 🔊'}
                      {report.mediaType === 'video' && report.fileCount <= 1 && ' 🎬'}
                    </div>
                    <div className="report-header-text">
                      <div className="report-reason">{report.topDetection || report.reason || 'Noise Report'}</div>
                      <div className="report-date">{formatDate(report.createdAt)}</div>
                      <div className="report-ai-chips">
                        {report.averageDecibel && <span className="report-chip decibel">🔊 {report.averageDecibel} dB</span>}
                        {report.distanceCategory && <span className="report-chip distance">📍 {report.distanceCategory}</span>}
                        {report.isReportable && <span className="report-chip reportable">⚡ Reportable</span>}
                        {report.city && <span className="report-chip city">🏙️ {report.city}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="report-header-right">
                    {report.noiseLevel && (
                      <div className="noise-level-badge" style={{ backgroundColor: getNoiseLevelBg(report.noiseLevel) }}>
                        <div className="noise-level-dot" style={{ backgroundColor: getNoiseLevelColor(report.noiseLevel) }}></div>
                        <span className="noise-level-text" style={{ color: getNoiseLevelColor(report.noiseLevel) }}>
                          {getNoiseLevelLabel(report.noiseLevel)}
                        </span>
                      </div>
                    )}
                    <span className="material-icons expand-icon">
                      {expandedReport === report._id ? "expand_less" : "expand_more"}
                    </span>
                  </div>
                </div>

                {expandedReport === report._id && (
                  <div className="report-details">
                    <div className="status-section">
                      <div className="status-badge" style={{ backgroundColor: getStatusColor(report.status || 'pending') }}>
                        <span className="material-icons">flag</span>
                        <span className="status-text">{getStatusLabel(report.status || 'pending')}</span>
                      </div>
                      {report.consecutiveDays > 1 && (
                        <div className="consecutive-days-badge">
                          <span className="material-icons">calendar_today</span>
                          <span className="consecutive-days-text">{report.consecutiveDays} consecutive days</span>
                        </div>
                      )}
                    </div>

                    <div 
                      className={`auto-response-section ${(!report.status || report.status === 'pending') ? 'auto-response-pending' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openStatusModal(report);
                      }}
                    >
                      <div className="auto-response-header">
                        <span className="material-icons">
                          {(!report.status || report.status === 'pending') ? "error" : "info"}
                        </span>
                        <span className={`auto-response-title ${(!report.status || report.status === 'pending') ? 'auto-response-title-pending' : ''}`}>
                          {(!report.status || report.status === 'pending') ? 'Pending Review' : 'System Response'}
                        </span>
                        <span className="material-icons edit-icon">edit</span>
                      </div>
                      <div className="auto-response-content">
                        <div className={`auto-response-text ${(!report.status || report.status === 'pending') ? 'auto-response-text-pending' : ''}`}>
                          {getCurrentResponse(report)}
                        </div>
                      </div>
                      <div className="tap-hint">
                        <span className={`tap-hint-text ${(!report.status || report.status === 'pending') ? 'tap-hint-text-pending' : ''}`}>
                          {(!report.status || report.status === 'pending') ? 'Click to send response' : 'Click to change response'}
                        </span>
                      </div>
                    </div>

                    {report.comment && (
                      <div className="detail-section">
                        <div className="detail-header">
                          <span className="material-icons">chat</span>
                          <div className="detail-label">Details</div>
                        </div>
                        <div className="detail-text">{report.comment}</div>
                      </div>
                    )}

                    {report.location && (
                      <div className="detail-section">
                        <div className="detail-header">
                          <span className="material-icons">location_on</span>
                          <div className="detail-label">Location</div>
                        </div>
                        <div className="detail-text">
                          {report.city && <div className="location-city">📍 {report.city}{report.location.address && report.location.address.region ? `, ${report.location.address.region}` : ''}</div>}
                          {report.location.latitude && <div>Lat: {report.location.latitude?.toFixed(6)}, Lon: {report.location.longitude?.toFixed(6)}</div>}
                        </div>
                        {report.location.latitude && (
                          <button 
                            className="map-button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openMap(report.location.latitude, report.location.longitude);
                            }}
                          >
                            <span className="material-icons">map</span>
                            <span>View on Map</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* AI Analysis Section */}
                    {(report.aiSummary || report.averageDecibel || report.distanceCategory || report.estimatedDistance || report.ai_distance_meters) && (
                      <div className="detail-section ai-section">
                        <div className="detail-header">
                          <span className="material-icons">psychology</span>
                          <div className="detail-label">AI Analysis</div>
                          {report.aiSummary && report.aiSummary.filesAnalyzed > 0 && (
                            <span className="files-analyzed-badge">{report.aiSummary.filesAnalyzed} file{report.aiSummary.filesAnalyzed > 1 ? 's' : ''} analyzed</span>
                          )}
                        </div>
                        <div className="ai-details-grid">
                          {report.aiSummary && report.aiSummary.topDetection && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Top Detection</span>
                              <span className="ai-detail-value">{report.aiSummary.topDetection}{report.aiSummary.topConfidence && <span className="confidence"> ({Math.round(report.aiSummary.topConfidence * 100)}%)</span>}</span>
                            </div>
                          )}
                          {(report.averageDecibel || (report.aiSummary && report.aiSummary.averageDecibel) || report.ai_decibel) && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Avg Decibel</span>
                              <span className="ai-detail-value decibel-value">🔊 {report.averageDecibel || (report.aiSummary && report.aiSummary.averageDecibel) || report.ai_decibel} dB{(report.aiSummary && report.aiSummary.maxDecibel) && <span className="confidence"> (max: {report.aiSummary.maxDecibel} dB)</span>}</span>
                            </div>
                          )}
                          {(report.estimatedDistance || (report.aiSummary && report.aiSummary.estimatedDistance) || report.ai_distance_meters) && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Est. Distance</span>
                              <span className="ai-detail-value distance-value">📏 {report.estimatedDistance || (report.aiSummary && report.aiSummary.estimatedDistance) || report.ai_distance_meters}m{(report.distanceCategory || (report.aiSummary && report.aiSummary.distanceCategory) || report.ai_distance_category) && <span className="distance-cat"> — {report.distanceCategory || (report.aiSummary && report.aiSummary.distanceCategory) || report.ai_distance_category}</span>}</span>
                            </div>
                          )}
                          {(report.ai_distance_description || (report.aiResults && report.aiResults[0] && report.aiResults[0].distance && report.aiResults[0].distance.description)) && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Distance Info</span>
                              <span className="ai-detail-value">{report.ai_distance_description || (report.aiResults[0].distance && report.aiResults[0].distance.description)}</span>
                            </div>
                          )}
                          {(report.ai_distance_reference_sound || (report.aiResults && report.aiResults[0] && report.aiResults[0].distance && report.aiResults[0].distance.reference_sound)) && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Similar To</span>
                              <span className="ai-detail-value">🔉 {report.ai_distance_reference_sound || (report.aiResults[0].distance && report.aiResults[0].distance.reference_sound)}</span>
                            </div>
                          )}
                          {report.isReportable && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Reportable</span>
                              <span className="ai-detail-value reportable-value">⚡ Yes — actionable noise</span>
                            </div>
                          )}
                          {report.aiSummary && report.aiSummary.severeCount > 0 && (
                            <div className="ai-detail-item">
                              <span className="ai-detail-label">Severe</span>
                              <span className="ai-detail-value severe-value">🔴 {report.aiSummary.severeCount} severe/critical detection{report.aiSummary.severeCount > 1 ? 's' : ''}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* AI Forensic Analysis buttons per file */}
                    {report.aiResults && report.aiResults.length > 0 && (
                      <div className="forensic-buttons-section">
                        {report.aiResults.map((aiResult, idx) => (
                          <button
                            key={idx}
                            className={`forensic-btn ${aiResult.is_reportable ? 'forensic-btn-reportable' : ''}`}
                            onClick={(e) => { e.stopPropagation(); openAiModal(aiResult); }}
                          >
                            <span className="material-icons" style={{ fontSize: 16 }}>biotech</span>
                            🔬 AI Forensic Analysis — File {idx + 1}
                            {aiResult.fileName ? ` (${aiResult.fileName.substring(0, 20)}...)` : ''}
                            {aiResult.is_reportable && <span className="forensic-reportable-badge">!</span>}
                            <span className="material-icons" style={{ fontSize: 16, marginLeft: 'auto' }}>chevron_right</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Render media — handles both multi-file attachments and single mediaUrl */}
                    {renderMediaSection(report)}

                    <div className="detail-section">
                      <div className="timestamp-text">
                        {new Date(report.createdAt).toLocaleString('en-US', {
                          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Status Modal */}
      {statusModalVisible && (
        <div className="modal-overlay status-modal-overlay" onClick={() => setStatusModalVisible(false)}>
          <div className="status-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="status-modal-header">
              <div className="status-modal-title">Update Report Status</div>
              <button onClick={() => setStatusModalVisible(false)} className="status-modal-close">
                <span className="material-icons">close</span>
              </button>
            </div>

            <div className="status-modal-content">
              {selectedReport && getAvailableResponses(selectedReport).map((response) => (
                <div
                  key={response.status}
                  className={`status-option ${selectedStatus === response.status ? 'status-option-selected' : ''}`}
                  onClick={() => setSelectedStatus(response.status)}
                >
                  <div className="status-option-header">
                    <div className="status-option-left">
                      <div className={`status-option-radio ${selectedStatus === response.status ? 'status-option-radio-selected' : ''}`}>
                        {selectedStatus === response.status && <div className="status-option-radio-inner"></div>}
                      </div>
                      <span className="material-icons status-option-icon">{response.icon}</span>
                      <span className="status-option-label" style={{ color: getStatusColor(response.status) }}>
                        {response.label}
                      </span>
                    </div>
                  </div>
                  <div className="status-option-text-container">
                    <div className="status-option-text">{response.text}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="status-modal-footer">
              <button className="cancel-button" onClick={() => setStatusModalVisible(false)}>
                Cancel
              </button>
              <button
                className={`save-button ${updatingStatus ? 'save-button-disabled' : ''}`}
                onClick={updateReportStatus}
                disabled={updatingStatus}
              >
                {updatingStatus ? (
                  <div className="loading-spinner small"></div>
                ) : (
                  <>
                    <span className="material-icons">check</span>
                    Save Status
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Modal */}
      {drawerVisible && (
        <div className="modal-container">
          <div className="overlay" onClick={closeDrawer}></div>
          <div className="drawer-container">
            <CustomDrawer navigation={navigation} onClose={closeDrawer} />
          </div>
        </div>
      )}

      {/* ── AI Forensic Analysis Modal ── */}
      {aiModalVisible && aiModalData && (
        <div className="ai-modal-overlay" onClick={() => setAiModalVisible(false)}>
          <div className="ai-modal-container" onClick={e => e.stopPropagation()}>
            <div className="ai-modal-header">
              <span className="ai-modal-title">🔬 AI Forensic Analysis</span>
              <button className="ai-modal-close" onClick={() => setAiModalVisible(false)}>
                <span className="material-icons">close</span>
              </button>
            </div>
            <div className="ai-modal-body">
              <div className="ai-file-info">
                <span className="material-icons" style={{ color: '#8B4513' }}>
                  {aiModalData.type === 'video' ? 'videocam' : 'audiotrack'}
                </span>
                <span className="ai-file-name">{aiModalData.fileName || 'Recording'}</span>
                {aiModalData.source && (
                  <span className={`source-pill ${aiModalData.source === 'live' ? 'source-live' : 'source-dl'}`}>
                    <span className="material-icons" style={{ fontSize: 12 }}>
                      {aiModalData.source === 'live' ? 'mic' : 'download'}
                    </span>
                    {aiModalData.source === 'live' ? 'Live' : 'Downloaded'}
                  </span>
                )}
              </div>
              {aiModalData.is_reportable && (
                <div className={`ai-alert ${aiModalData.severity_name === 'CRITICAL' ? 'ai-alert-critical' : 'ai-alert-reportable'}`}>
                  <span className="material-icons">warning</span>
                  <div>
                    <div className="ai-alert-title">
                      {aiModalData.severity_name === 'CRITICAL' ? '🚨 CRITICAL VIOLATION' : '⚠️ REPORTABLE NOISE'}
                    </div>
                    {aiModalData.recommendation && <div className="ai-alert-sub">{aiModalData.recommendation}</div>}
                  </div>
                </div>
              )}
              <div className="ai-metrics-grid">
                <div className="ai-metric-card">
                  <span className="material-icons">volume_up</span>
                  <div className="ai-metric-value">{aiModalData.decibel ?? 0} dB</div>
                  <div className="ai-metric-label">DECIBEL</div>
                </div>
                <div className="ai-metric-card">
                  <span className="material-icons">speed</span>
                  <div className="ai-metric-value">{aiModalData.noise_level?.level || 'N/A'}</div>
                  <div className="ai-metric-label">NOISE LEVEL</div>
                </div>
                <div className="ai-metric-card">
                  <span className="material-icons">near_me</span>
                  <div className="ai-metric-value">~{aiModalData.distance?.meters ?? 0}m</div>
                  <div className="ai-metric-label">DISTANCE</div>
                </div>
              </div>
              {aiModalData.distance && (
                <div className="ai-section">
                  <div className="ai-section-header"><span className="material-icons">explore</span><span>Distance Estimation</span></div>
                  <div className="ai-dist-cat">{aiModalData.distance.category || 'Unknown'}</div>
                  <div className="ai-dist-meters">{aiModalData.distance.meters} meters from source</div>
                  {aiModalData.distance.reference_sound && <div className="ai-dist-ref">Based on {aiModalData.distance.reference_sound} ({aiModalData.distance.reference_db}dB at 1m)</div>}
                  {aiModalData.distance.description && <div className="ai-dist-desc">{aiModalData.distance.description}</div>}
                </div>
              )}
              {aiModalData.reasons && aiModalData.reasons.length > 0 && (
                <div className="ai-section ai-section-red">
                  <div className="ai-section-header" style={{ color: '#F44336' }}>
                    <span className="material-icons" style={{ color: '#F44336' }}>report_problem</span>
                    <span>Violation Reasons</span>
                  </div>
                  {aiModalData.reasons.map((r, i) => (
                    <div key={i} className="ai-reason-row">
                      <span className="material-icons" style={{ color: '#F44336', fontSize: 16 }}>error</span>
                      <span>{r}</span>
                    </div>
                  ))}
                </div>
              )}
              {aiModalData.detections && aiModalData.detections.length > 0 && (
                <div className="ai-section">
                  <div className="ai-section-header"><span className="material-icons">list</span><span>Sound Classifications</span></div>
                  {aiModalData.detections.map((det, i) => (
                    <div key={i} className="ai-detection-row">
                      <div className={`ai-det-rank ${i === 0 ? 'ai-det-rank-gold' : 'ai-det-rank-dark'}`}>#{i+1}</div>
                      <div className="ai-det-content">
                        <div className="ai-det-class">{det.class}</div>
                        <div className="ai-conf-row">
                          <div className="ai-conf-bg"><div className="ai-conf-fill" style={{ width: `${(det.confidence * 100).toFixed(1)}%` }} /></div>
                          <span className="ai-conf-pct">{(det.confidence * 100).toFixed(1)}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {aiModalData.processing_time != null && (
                <div className="ai-footer">
                  <span className="material-icons" style={{ fontSize: 14, color: '#DAA520' }}>schedule</span>
                  <span>Processed in {aiModalData.processing_time}s</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default NoiseReports;