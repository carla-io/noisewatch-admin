import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './Profile.css';

const API_BASE_URL = 'https://backend-noisewatch.onrender.com';

const Profile = () => {
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('profile');

  // Edit profile state
  const [editFormData, setEditFormData] = useState({ username: '', email: '' });
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState('');
  const [updateError, setUpdateError] = useState('');

  // Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  // Avatar state
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [imagePreview, setImagePreview] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [avatarSuccess, setAvatarSuccess] = useState('');
  const [avatarError, setAvatarError] = useState('');

  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  // ─── Fetch Profile ────────────────────────────────────────────────────────
  const fetchProfile = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('userToken');
      if (!token) { navigate('/login'); return; }

      const response = await axios.get(`${API_BASE_URL}/user/profile`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.data.success) {
        const userData = response.data.user;
        setProfileData(userData);
        setEditFormData({ username: userData.username || '', email: userData.email || '' });
        localStorage.setItem('userData', JSON.stringify(userData));
        localStorage.setItem('userId', userData.id || userData._id);
        localStorage.setItem('userType', userData.userType || 'user');
      }
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.clear();
        navigate('/login');
        return;
      }
      const stored = localStorage.getItem('userData');
      if (stored) {
        const userData = JSON.parse(stored);
        setProfileData(userData);
        setEditFormData({ username: userData.username || '', email: userData.email || '' });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProfile(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Update Profile ───────────────────────────────────────────────────────
  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setUpdateError('');
    setUpdateSuccess('');

    if (!editFormData.username.trim() || editFormData.username.trim().length < 3) {
      setUpdateError('Username must be at least 3 characters.'); return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(editFormData.email.trim())) {
      setUpdateError('Please enter a valid email address.'); return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(editFormData.username.trim())) {
      setUpdateError('Username can only contain letters, numbers, and underscores.'); return;
    }

    try {
      setIsUpdating(true);
      const token = localStorage.getItem('userToken');
      const userId = localStorage.getItem('userId');

      const formData = new FormData();
      formData.append('username', editFormData.username.trim());
      formData.append('email', editFormData.email.trim());
      if (profileData?.userType) formData.append('userType', profileData.userType);

      const response = await axios.put(`${API_BASE_URL}/user/update/${userId}`, formData, {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
      });

      if (response.data.user) {
        setProfileData(response.data.user);
        localStorage.setItem('userData', JSON.stringify(response.data.user));
        setUpdateSuccess('Profile updated successfully!');
        setTimeout(() => setUpdateSuccess(''), 4000);
      }
    } catch (error) {
      setUpdateError(error.response?.data?.message || 'Failed to update profile.');
    } finally {
      setIsUpdating(false);
    }
  };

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

  // ─── Change Password ──────────────────────────────────────────────────────
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!passwordForm.currentPassword) { setPasswordError('Current password is required.'); return; }
    if (passwordForm.newPassword.length < 8) { setPasswordError('New password must be at least 8 characters.'); return; }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) { setPasswordError('New passwords do not match.'); return; }
    if (passwordForm.currentPassword === passwordForm.newPassword) { setPasswordError('New password must be different from current password.'); return; }

    try {
      setIsChangingPassword(true);
      const token = localStorage.getItem('userToken');
      const userId = localStorage.getItem('userId');

      await axios.put(
        `${API_BASE_URL}/user/change-password/${userId}`,
        {
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        },
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      setPasswordSuccess('Password changed successfully!');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setPasswordSuccess(''), 4000);
    } catch (error) {
      setPasswordError(error.response?.data?.message || 'Failed to change password. Please check your current password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // ─── Avatar Upload ────────────────────────────────────────────────────────
  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setAvatarError('Please select an image file.'); return; }
    if (file.size > 5 * 1024 * 1024) { setAvatarError('Image must be less than 5MB.'); return; }
    setSelectedImage(file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleAvatarUpload = async () => {
    if (!selectedImage) return;
    setAvatarError('');
    setAvatarSuccess('');
    try {
      setIsUploadingPhoto(true);
      const token = localStorage.getItem('userToken');
      const userId = localStorage.getItem('userId');

      const formData = new FormData();
      formData.append('profilePhoto', selectedImage);
      if (profileData) {
        formData.append('username', profileData.username);
        formData.append('email', profileData.email);
        if (profileData.userType) formData.append('userType', profileData.userType);
      }

      const response = await axios.put(`${API_BASE_URL}/user/update/${userId}`, formData, {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
      });

      if (response.data.user) {
        setProfileData(response.data.user);
        localStorage.setItem('userData', JSON.stringify(response.data.user));
        setSelectedImage(null);
        setImagePreview(null);
        setAvatarSuccess('Profile photo updated!');
        setTimeout(() => setAvatarSuccess(''), 4000);
      }
    } catch (error) {
      setAvatarError(error.response?.data?.message || 'Failed to upload photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleCancelAvatar = () => {
    setSelectedImage(null);
    setImagePreview(null);
    setAvatarError('');
  };

  // ─── Helpers ──────────────────────────────────────────────────────────────
  const getUserTypeDisplay = (userType) => {
    switch (userType?.toLowerCase()) {
      case 'admin':
      case 'administrator': return 'System Administrator';
      default: return 'Community Member';
    }
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getPasswordStrength = (pw) => {
    if (!pw) return null;
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (score <= 1) return { label: 'Weak', color: '#e74c3c', width: '25%' };
    if (score <= 2) return { label: 'Fair', color: '#f39c12', width: '50%' };
    if (score <= 3) return { label: 'Good', color: '#3498db', width: '75%' };
    return { label: 'Strong', color: '#27ae60', width: '100%' };
  };

  // ─── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="pf-loading">
        <div className="pf-spinner" />
        <span>Loading profile…</span>
      </div>
    );
  }

  const user = profileData || { username: 'User', email: 'user@example.com', userType: 'user', profilePhoto: null };
  const strength = getPasswordStrength(passwordForm.newPassword);

  const tabs = [
    { id: 'profile', label: 'Public profile', icon: 'person' },
    { id: 'password', label: 'Password & security', icon: 'lock' },
  ];

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="pf-root">
      {/* Top bar */}
      <div className="pf-topbar">
        <button className="pf-back-btn" onClick={() => navigate(-1)}>
          <span className="material-icons">arrow_back</span>
          <span>Settings</span>
        </button>
        <div className="pf-topbar-title">Account Settings</div>
      </div>

      <div className="pf-layout">
        {/* ── Left sidebar ── */}
        <aside className="pf-sidebar">
          {/* Avatar block */}
          <div className="pf-avatar-block">
            <div className="pf-avatar-wrap">
              {imagePreview || user.profilePhoto ? (
                <img
                  src={imagePreview || user.profilePhoto}
                  alt="Avatar"
                  className="pf-avatar-img"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              ) : (
                <div className="pf-avatar-initials">{getInitials(user.username)}</div>
              )}
              <button
                className="pf-avatar-edit-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Change photo"
              >
                <span className="material-icons">photo_camera</span>
              </button>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              accept="image/*"
              onChange={handleImageSelect}
            />

            {selectedImage && (
              <div className="pf-avatar-actions">
                {avatarError && <p className="pf-avatar-error">{avatarError}</p>}
                {avatarSuccess && <p className="pf-avatar-success">{avatarSuccess}</p>}
                <button
                  className="pf-btn pf-btn-primary pf-btn-sm"
                  onClick={handleAvatarUpload}
                  disabled={isUploadingPhoto}
                >
                  {isUploadingPhoto ? <span className="pf-btn-spinner" /> : 'Upload photo'}
                </button>
                <button className="pf-btn pf-btn-ghost pf-btn-sm" onClick={handleCancelAvatar}>
                  Cancel
                </button>
              </div>
            )}
            {!selectedImage && avatarSuccess && (
              <p className="pf-avatar-success">{avatarSuccess}</p>
            )}

            <div className="pf-sidebar-name">{user.username}</div>
            <div className="pf-sidebar-email">{user.email}</div>
            <div className={`pf-role-badge ${user.userType?.toLowerCase() === 'admin' || user.userType?.toLowerCase() === 'administrator' ? 'pf-role-admin' : 'pf-role-user'}`}>
              {getUserTypeDisplay(user.userType)}
            </div>
          </div>

          {/* Nav */}
          <nav className="pf-sidebar-nav">
            <div className="pf-nav-group-label">Account</div>
            {tabs.map(tab => (
              <button
                key={tab.id}
                className={`pf-nav-item ${activeTab === tab.id ? 'pf-nav-item--active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span className="material-icons pf-nav-icon">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* ── Main content ── */}
        <main className="pf-main">

          {/* ── PUBLIC PROFILE TAB ── */}
          {activeTab === 'profile' && (
            <section className="pf-section">
              <div className="pf-section-header">
                <h2 className="pf-section-title">Public profile</h2>
                <p className="pf-section-desc">This information will appear on your profile page.</p>
              </div>

              <form onSubmit={handleProfileUpdate} className="pf-form" noValidate>
                {updateSuccess && (
                  <div className="pf-alert pf-alert-success">
                    <span className="material-icons">check_circle</span>
                    {updateSuccess}
                  </div>
                )}
                {updateError && (
                  <div className="pf-alert pf-alert-error">
                    <span className="material-icons">error</span>
                    {updateError}
                  </div>
                )}

                <div className="pf-form-row">
                  {/* Username */}
                  <div className="pf-field">
                    <label className="pf-label" htmlFor="pf-username">
                      Username <span className="pf-required">*</span>
                    </label>
                    <div className="pf-input-wrap pf-input-prefix">
                      <span className="pf-input-addon">@</span>
                      <input
                        id="pf-username"
                        type="text"
                        className="pf-input pf-input-has-addon"
                        value={editFormData.username}
                        onChange={(e) => setEditFormData(p => ({ ...p, username: e.target.value }))}
                        placeholder="your_username"
                        autoComplete="username"
                      />
                    </div>
                    <span className="pf-hint">Only letters, numbers, and underscores. Min 3 characters.</span>
                  </div>

                  {/* Email */}
                  <div className="pf-field">
                    <label className="pf-label" htmlFor="pf-email">
                      Email address <span className="pf-required">*</span>
                    </label>
                    <input
                      id="pf-email"
                      type="email"
                      className="pf-input"
                      value={editFormData.email}
                      onChange={(e) => setEditFormData(p => ({ ...p, email: e.target.value }))}
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </div>
                </div>

                {/* Read-only */}
                <div className="pf-field pf-field--half">
                  <label className="pf-label">Role</label>
                  <input type="text" className="pf-input pf-input-readonly" value={getUserTypeDisplay(user.userType)} readOnly />
                  <span className="pf-hint">Your role is managed by a system administrator.</span>
                </div>

                <div className="pf-form-footer">
                  <button
                    type="submit"
                    className="pf-btn pf-btn-primary"
                    disabled={isUpdating}
                  >
                    {isUpdating ? <><span className="pf-btn-spinner" /> Saving…</> : 'Save profile'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* ── PASSWORD TAB ── */}
          {activeTab === 'password' && (
            <section className="pf-section">
              <div className="pf-section-header">
                <h2 className="pf-section-title">Change password</h2>
                <p className="pf-section-desc">
                  Update your password regularly to keep your account secure. Use at least 8 characters.
                </p>
              </div>

              <form onSubmit={handleChangePassword} className="pf-form" noValidate>
                {passwordSuccess && (
                  <div className="pf-alert pf-alert-success">
                    <span className="material-icons">check_circle</span>
                    {passwordSuccess}
                  </div>
                )}
                {passwordError && (
                  <div className="pf-alert pf-alert-error">
                    <span className="material-icons">error</span>
                    {passwordError}
                  </div>
                )}

                {/* Current password */}
                <div className="pf-field pf-field--half">
                  <label className="pf-label" htmlFor="pf-current-pw">
                    Current password <span className="pf-required">*</span>
                  </label>
                  <div className="pf-input-wrap pf-input-password">
                    <input
                      id="pf-current-pw"
                      type={showCurrentPw ? 'text' : 'password'}
                      className="pf-input pf-input-has-eye"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm(p => ({ ...p, currentPassword: e.target.value }))}
                      placeholder="Enter current password"
                      autoComplete="current-password"
                    />
                    <button type="button" className="pf-eye-btn" onClick={() => setShowCurrentPw(v => !v)}>
                      <span className="material-icons">{showCurrentPw ? 'visibility_off' : 'visibility'}</span>
                    </button>
                  </div>
                </div>

                <div className="pf-pw-divider" />

                {/* New password */}
                <div className="pf-field pf-field--half">
                  <label className="pf-label" htmlFor="pf-new-pw">
                    New password <span className="pf-required">*</span>
                  </label>
                  <div className="pf-input-wrap pf-input-password">
                    <input
                      id="pf-new-pw"
                      type={showNewPw ? 'text' : 'password'}
                      className="pf-input pf-input-has-eye"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm(p => ({ ...p, newPassword: e.target.value }))}
                      placeholder="Min. 8 characters"
                      autoComplete="new-password"
                    />
                    <button type="button" className="pf-eye-btn" onClick={() => setShowNewPw(v => !v)}>
                      <span className="material-icons">{showNewPw ? 'visibility_off' : 'visibility'}</span>
                    </button>
                  </div>

                  {/* Strength meter */}
                  {passwordForm.newPassword && strength && (
                    <div className="pf-strength">
                      <div className="pf-strength-bar">
                        <div className="pf-strength-fill" style={{ width: strength.width, background: strength.color }} />
                      </div>
                      <span className="pf-strength-label" style={{ color: strength.color }}>{strength.label}</span>
                    </div>
                  )}

                  <div className="pf-pw-checklist">
                    {[
                      { label: 'At least 8 characters', ok: passwordForm.newPassword.length >= 8 },
                      { label: 'At least one uppercase letter', ok: /[A-Z]/.test(passwordForm.newPassword) },
                      { label: 'At least one number', ok: /[0-9]/.test(passwordForm.newPassword) },
                      { label: 'At least one special character', ok: /[^A-Za-z0-9]/.test(passwordForm.newPassword) },
                    ].map((rule, i) => (
                      <div key={i} className={`pf-pw-rule ${rule.ok ? 'pf-pw-rule--ok' : ''}`}>
                        <span className="material-icons pf-pw-rule-icon">
                          {rule.ok ? 'check_circle' : 'radio_button_unchecked'}
                        </span>
                        {rule.label}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Confirm password */}
                <div className="pf-field pf-field--half">
                  <label className="pf-label" htmlFor="pf-confirm-pw">
                    Confirm new password <span className="pf-required">*</span>
                  </label>
                  <div className="pf-input-wrap pf-input-password">
                    <input
                      id="pf-confirm-pw"
                      type={showConfirmPw ? 'text' : 'password'}
                      className={`pf-input pf-input-has-eye ${passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword ? 'pf-input-error' : ''} ${passwordForm.confirmPassword && passwordForm.newPassword === passwordForm.confirmPassword ? 'pf-input-ok' : ''}`}
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm(p => ({ ...p, confirmPassword: e.target.value }))}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                    />
                    <button type="button" className="pf-eye-btn" onClick={() => setShowConfirmPw(v => !v)}>
                      <span className="material-icons">{showConfirmPw ? 'visibility_off' : 'visibility'}</span>
                    </button>
                  </div>
                  {passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword && (
                    <span className="pf-field-error">Passwords do not match.</span>
                  )}
                  {passwordForm.confirmPassword && passwordForm.newPassword === passwordForm.confirmPassword && (
                    <span className="pf-field-ok">
                      <span className="material-icons" style={{ fontSize: 14 }}>check</span> Passwords match
                    </span>
                  )}
                </div>

                <div className="pf-form-footer">
                  <button
                    type="submit"
                    className="pf-btn pf-btn-primary"
                    disabled={isChangingPassword}
                  >
                    {isChangingPassword
                      ? <><span className="pf-btn-spinner" /> Updating…</>
                      : 'Update password'}
                  </button>
                  <button
                    type="button"
                    className="pf-btn pf-btn-ghost"
                    onClick={() => setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })}
                  >
                    Clear
                  </button>
                </div>
              </form>
            </section>
          )}

        </main>
      </div>
    </div>
  );
};

export default Profile;