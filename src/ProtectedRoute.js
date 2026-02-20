import React from 'react';
import { Navigate } from 'react-router-dom';

const ProtectedRoute = ({ children }) => {
  // Check if user is authenticated
  const isAuthenticated = localStorage.getItem('isAuthenticated') === 'true';
  const userToken = localStorage.getItem('userToken');
  const userType = localStorage.getItem('userType');

  // Check if user is authenticated and is admin
  if (!isAuthenticated || !userToken || userType !== 'admin') {
    // Clear any invalid data
    localStorage.removeItem('userToken');
    localStorage.removeItem('userData');
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userId');
    localStorage.removeItem('userType');
    
    // Redirect to login page
    return <Navigate to="/login" replace />;
  }

  // If authenticated, render the child component
  return children;
};

export default ProtectedRoute;