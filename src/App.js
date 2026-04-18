import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './Login';
import Register from './Register';
import AdminDashboard from './Admin/AdminDashboard';
import UserManagement from './Admin/UserManagement';
import NoiseReports from './Admin/NoiseReports';
import CustomDrawer from './Admin/CustomDrawer';
import Analytics from './Admin/Analytics';
import Profile from './Admin/Profile';
import Notification from './Admin/Notification';
import Export from './Admin/Export';
import ForumModeration from './Admin/ForumModeration';
import Heatmap from './Admin/Heatmap';
import ProtectedRoute from './ProtectedRoute';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          {/* Root redirect */}
          <Route 
            path="/" 
            element={
              localStorage.getItem('isAuthenticated') === 'true' 
                ? <Navigate to="/dashboard" replace /> 
                : <Navigate to="/login" replace />
            } 
          />
          
          {/* Protected Admin Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute>
                <UserManagement />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute>
                <NoiseReports />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/drawer"
            element={
              <ProtectedRoute>
                <CustomDrawer />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute>
                <Analytics />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/notification"
            element={
              <ProtectedRoute>
                <Notification />
              </ProtectedRoute>
            }
          />
          
          <Route
            path="/admin/export"
            element={
              <ProtectedRoute>
                <Export />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/forum"
            element={
              <ProtectedRoute>
                <ForumModeration />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/heatmap"
            element={
              <ProtectedRoute>
                <Heatmap />
              </ProtectedRoute>
            }
          />
          
          {/* Catch all - redirect to appropriate page */}
          <Route 
            path="*" 
            element={
              localStorage.getItem('isAuthenticated') === 'true'
                ? <Navigate to="/dashboard" replace />
                : <Navigate to="/login" replace />
            } 
          />
        </Routes>
      </div>
    </Router>
  );
}

export default App;