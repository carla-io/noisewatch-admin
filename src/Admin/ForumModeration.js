import { useState, useEffect, useCallback, useRef } from 'react';
import './ForumModeration.css';
import CustomDrawer from './CustomDrawer';
import API_BASE_URL from '../utils/api';

const DELETE_REASONS = [
  { value: 'Offensive Language',       label: 'Offensive Language',       desc: 'Contains profanity, slurs, or hateful speech' },
  { value: 'Inappropriate Content',    label: 'Inappropriate Content',    desc: 'Sexually explicit, graphic, or disturbing material' },
  { value: 'Community Guidelines Violation', label: 'Community Guidelines Violation', desc: 'Violates NOISEWATCH community rules' },
  { value: 'Spam or Misleading',       label: 'Spam or Misleading',       desc: 'Repetitive, promotional, or false information' },
  { value: 'Harassment or Bullying',   label: 'Harassment or Bullying',   desc: 'Targeting or threatening another user' },
  { value: 'Off-Topic Content',        label: 'Off-Topic Content',        desc: 'Not related to noise disturbance topics' },
  { value: 'Privacy Violation',        label: 'Privacy Violation',        desc: 'Shares personal information without consent' },
];

// ── Delete Reason Modal ───────────────────────────────────────────────────────
const DeleteReasonModal = ({ visible, onConfirm, onCancel, target }) => {
  const [selected, setSelected] = useState('');
  const [custom, setCustom]     = useState('');

  if (!visible) return null;

  const handleConfirm = () => {
    const reason = selected === 'Other' ? custom.trim() : selected;
    if (!reason) return alert('Please select or enter a reason.');
    onConfirm(reason);
    setSelected(''); setCustom('');
  };

  return (
    <div className="fm-modal-overlay" onClick={onCancel}>
      <div className="fm-modal" onClick={e => e.stopPropagation()}>
        <div className="fm-modal-header">
          <span className="material-icons fm-modal-icon">gavel</span>
          <div>
            <h3 className="fm-modal-title">Remove {target === 'comment' ? 'Comment' : 'Post'}</h3>
            <p className="fm-modal-sub">Select a reason for removal. The user will be notified.</p>
          </div>
        </div>

        <div className="fm-reasons">
          {DELETE_REASONS.map(r => (
            <button
              key={r.value}
              className={`fm-reason-btn${selected === r.value ? ' selected' : ''}`}
              onClick={() => setSelected(r.value)}
            >
              <span className="material-icons fm-reason-icon">
                {selected === r.value ? 'radio_button_checked' : 'radio_button_unchecked'}
              </span>
              <div>
                <div className="fm-reason-label">{r.label}</div>
                <div className="fm-reason-desc">{r.desc}</div>
              </div>
            </button>
          ))}
          <button
            className={`fm-reason-btn${selected === 'Other' ? ' selected' : ''}`}
            onClick={() => setSelected('Other')}
          >
            <span className="material-icons fm-reason-icon">
              {selected === 'Other' ? 'radio_button_checked' : 'radio_button_unchecked'}
            </span>
            <div><div className="fm-reason-label">Other</div></div>
          </button>
          {selected === 'Other' && (
            <textarea
              className="fm-reason-custom"
              placeholder="Describe the reason..."
              value={custom}
              onChange={e => setCustom(e.target.value)}
              maxLength={200}
              rows={3}
            />
          )}
        </div>

        <div className="fm-modal-footer">
          <button className="fm-modal-cancel" onClick={onCancel}>Cancel</button>
          <button className="fm-modal-confirm" onClick={handleConfirm} disabled={!selected}>
            <span className="material-icons" style={{fontSize:'16px',marginRight:'6px'}}>delete_outline</span>
            Remove
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Admin Create Post Modal ───────────────────────────────────────────────────
const AdminCreatePostModal = ({ visible, onClose, onPosted }) => {
  const [text, setText]       = useState('');
  const [mediaFile, setMediaFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef();

  const handleFile = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setMediaFile(f);
    setPreview({ url: URL.createObjectURL(f), type: f.type.startsWith('video/') ? 'video' : 'image' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() && !mediaFile) return alert('Add text or media.');
    const token = localStorage.getItem('userToken');
    setLoading(true);
    try {
      const form = new FormData();
      if (text.trim()) form.append('text', text.trim());
      if (mediaFile) form.append('media', mediaFile);
      const res = await fetch(`${API_BASE_URL}/forum/admin/posts`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error || 'Failed to post.'); return; }
      onPosted(data.post);
      setText(''); setMediaFile(null); setPreview(null);
      onClose();
    } catch { alert('Network error.'); }
    finally { setLoading(false); }
  };

  if (!visible) return null;
  return (
    <div className="fm-modal-overlay" onClick={onClose}>
      <div className="fm-modal fm-create-modal" onClick={e => e.stopPropagation()}>
        <div className="fm-modal-header">
          <span className="material-icons fm-modal-icon">edit_note</span>
          <div>
            <h3 className="fm-modal-title">Post as Admin</h3>
            <p className="fm-modal-sub">Your post will appear in the community forum with an Admin badge.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '18px 20px' }}>
          <textarea
            className="fm-create-textarea"
            placeholder="Share an announcement or community update..."
            value={text}
            onChange={e => setText(e.target.value)}
            maxLength={1000}
            rows={4}
          />
          {preview && (
            <div className="fm-create-preview">
              {preview.type === 'image'
                ? <img src={preview.url} alt="preview" className="fm-create-preview-img" />
                : <video src={preview.url} controls className="fm-create-preview-img" />
              }
              <button type="button" className="fm-create-remove-media" onClick={() => { setMediaFile(null); setPreview(null); }}>
                <span className="material-icons" style={{ fontSize: 18 }}>close</span>
              </button>
            </div>
          )}
          <div className="fm-create-actions">
            <button type="button" className="fm-create-media-btn" onClick={() => fileRef.current.click()}>
              <span className="material-icons" style={{ fontSize: 16, marginRight: 4 }}>attach_file</span>
              Attach Media
            </button>
            <input ref={fileRef} type="file" accept="image/*,video/*" style={{ display: 'none' }} onChange={handleFile} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="fm-modal-cancel" onClick={onClose}>Cancel</button>
              <button type="submit" className="fm-modal-confirm fm-post-btn" disabled={loading || (!text.trim() && !mediaFile)}>
                {loading ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Admin Reply Modal ─────────────────────────────────────────────────────────
const AdminReplyModal = ({ visible, post, onClose, onCommented }) => {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const token = localStorage.getItem('userToken');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/forum/admin/posts/${post._id}/comments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error || 'Failed to comment.'); return; }
      onCommented(post._id, data.comments);
      setText('');
      onClose();
    } catch { alert('Network error.'); }
    finally { setLoading(false); }
  };

  if (!visible) return null;
  return (
    <div className="fm-modal-overlay" onClick={onClose}>
      <div className="fm-modal fm-create-modal" onClick={e => e.stopPropagation()}>
        <div className="fm-modal-header">
          <span className="material-icons fm-modal-icon">reply</span>
          <div>
            <h3 className="fm-modal-title">Reply as Admin</h3>
            <p className="fm-modal-sub">Your reply will be labeled as an Admin comment.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '18px 20px' }}>
          <textarea
            className="fm-create-textarea"
            placeholder="Write your admin reply..."
            value={text}
            onChange={e => setText(e.target.value)}
            maxLength={500}
            rows={3}
          />
          <div className="fm-create-actions">
            <div />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="fm-modal-cancel" onClick={onClose}>Cancel</button>
              <button type="submit" className="fm-modal-confirm fm-post-btn" disabled={loading || !text.trim()}>
                {loading ? 'Sending...' : 'Reply'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

const ForumModeration = () => {
  const [drawerVisible, setDrawerVisible]   = useState(false);
  const [posts, setPosts]                   = useState([]);
  const [loading, setLoading]               = useState(true);
  const [search, setSearch]                 = useState('');
  const [page, setPage]                     = useState(1);
  const [totalPages, setTotalPages]         = useState(1);
  const [total, setTotal]                   = useState(0);
  const [stats, setStats]                   = useState(null);
  const [expandedPost, setExpandedPost]     = useState(null);
  const [deleteModal, setDeleteModal]       = useState({ visible: false, postId: null, commentId: null });
  const [createVisible, setCreateVisible]   = useState(false);
  const [replyPost, setReplyPost]           = useState(null);
  const [replyComment, setReplyComment]     = useState(null); // { postId, commentId }
  const [replyText, setReplyText]           = useState('');
  const [replyLoading, setReplyLoading]     = useState(false);
  const [fetchError, setFetchError]         = useState(null);
  const [lightbox, setLightbox]             = useState(null); // image url

  // Always read token fresh so it's never stale
  const getToken = () => localStorage.getItem('userToken');

  const fetchPosts = useCallback(async (p = 1, q = '') => {
    const token = getToken();
    setFetchError(null);
    try {
      setLoading(true);
      const res = await fetch(
        `${API_BASE_URL}/forum/admin/posts?page=${p}&limit=15&search=${encodeURIComponent(q)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok) {
        console.error('Forum admin posts error:', res.status, data);
        setFetchError(`Error ${res.status}: ${data.error || data.message || 'Failed to load posts'}`);
        return;
      }
      if (data.success) {
        setPosts(data.posts);
        setTotalPages(data.pages);
        setTotal(data.total);
        setPage(p);
      }
    } catch (e) {
      console.error('fetchPosts network error:', e);
      setFetchError('Network error — could not reach the server.');
    } finally { setLoading(false); }
  }, []);

  const fetchStats = useCallback(async () => {
    const token = getToken();
    try {
      const res = await fetch(`${API_BASE_URL}/forum/admin/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setStats(data);
    } catch {}
  }, []);

  useEffect(() => { fetchPosts(1); fetchStats(); }, [fetchPosts, fetchStats]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchPosts(1, search);
  };

  const deletePost = async (postId, reason) => {
    const token = getToken();
    try {
      const res = await fetch(`${API_BASE_URL}/forum/admin/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (res.ok) {
        setPosts(prev => prev.map(p =>
          p._id === postId
            ? { ...p, isDeleted: true, deletedReason: reason }
            : p
        ));
        setTotal(prev => prev - 1);
        if (expandedPost?._id === postId) setExpandedPost(null);
        fetchStats();
      }
    } catch (e) { alert('Failed to delete post.'); }
  };

  const deleteComment = async (postId, commentId) => {
    const token = getToken();
    try {
      const res = await fetch(`${API_BASE_URL}/forum/admin/posts/${postId}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setPosts(prev => prev.map(p =>
          p._id === postId
            ? { ...p, comments: p.comments.filter(c => c._id !== commentId), commentCount: p.commentCount - 1 }
            : p
        ));
        if (expandedPost?._id === postId) {
          setExpandedPost(prev => ({ ...prev, comments: prev.comments.filter(c => c._id !== commentId) }));
        }
        fetchStats();
      }
    } catch { alert('Failed to delete comment.'); }
  };

  const openDeleteModal = (postId, commentId = null) => {
    setDeleteModal({ visible: true, postId, commentId });
  };

  const handleDeleteConfirm = async (reason) => {
    const { postId, commentId } = deleteModal;
    setDeleteModal({ visible: false, postId: null, commentId: null });
    if (commentId) await deleteComment(postId, commentId);
    else           await deletePost(postId, reason);
  };

  const handlePosted = (newPost) => {
    setPosts(prev => [{ ...newPost, likeCount: 0, commentCount: 0 }, ...prev]);
    setTotal(prev => prev + 1);
    fetchStats();
  };

  const handleCommented = (postId, comments) => {
    setPosts(prev => prev.map(p =>
      p._id === postId ? { ...p, comments, commentCount: comments.length } : p
    ));
    if (expandedPost?._id === postId) {
      setExpandedPost(prev => ({ ...prev, comments }));
    }
    fetchStats();
  };

  const handleLikePost = async (postId) => {
    const token = getToken();
    try {
      const res = await fetch(`${API_BASE_URL}/forum/posts/${postId}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setPosts(prev => prev.map(p =>
          p._id === postId ? { ...p, likeCount: data.likeCount, likedByMe: data.likedByMe } : p
        ));
        if (expandedPost?._id === postId) {
          setExpandedPost(prev => ({ ...prev, likeCount: data.likeCount, likedByMe: data.likedByMe }));
        }
      }
    } catch {}
  };

  const handleReplyToComment = async (postId, commentId) => {
    if (!replyText.trim()) return;
    const token = getToken();
    setReplyLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/forum/admin/posts/${postId}/comments/${commentId}/replies`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: replyText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error || 'Failed to reply.'); return; }
      handleCommented(postId, data.comments);
      setReplyText('');
      setReplyComment(null);
    } catch { alert('Network error.'); }
    finally { setReplyLoading(false); }
  };

  const timeAgo = (ts) => {
    const d = new Date(ts), now = new Date();
    const dm = Math.floor((now - d) / 60000), dh = Math.floor(dm / 60), dd = Math.floor(dh / 24);
    if (dm < 1) return 'Just now';
    if (dm < 60) return `${dm}m ago`;
    if (dh < 24) return `${dh}h ago`;
    if (dd < 7) return `${dd}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="fm-root">
      {/* Overlay — closes drawer when clicked */}
      <div
        className={`fm-drawer-overlay${drawerVisible ? ' visible' : ''}`}
        onClick={() => setDrawerVisible(false)}
      />
      <CustomDrawer isOpen={drawerVisible} onClose={() => setDrawerVisible(false)} />

      <div className="fm-main">
        {/* Header */}
        <div className="fm-header">
          <button className="fm-menu-btn" onClick={() => setDrawerVisible(true)}>☰</button>
          <div style={{ flex: 1 }}>
            <h1 className="fm-title">Community Forum Moderation</h1>
            <p className="fm-subtitle">Review and moderate user posts</p>
          </div>
          <button className="fm-create-post-btn" onClick={() => setCreateVisible(true)}>
            <span className="material-icons" style={{ fontSize: 18, marginRight: 6, verticalAlign: 'middle' }}>add_circle_outline</span>
            Create Post
          </button>
        </div>

        {/* Stats */}
        {stats && (
          <div className="fm-stats">
            {[
              { label: 'Total Posts',    value: stats.totalPosts,    icon: 'article' },
              { label: 'Total Comments', value: stats.totalComments, icon: 'chat_bubble_outline' },
              { label: 'Total Likes',    value: stats.totalLikes,    icon: 'thumb_up_off_alt' },
            ].map((s, i) => (
              <div key={i} className="fm-stat-card">
                <span className="material-icons fm-stat-icon">{s.icon}</span>
                <span className="fm-stat-value">{s.value}</span>
                <span className="fm-stat-label">{s.label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Search */}
        <form className="fm-search-row" onSubmit={handleSearch}>
          <input
            className="fm-search"
            placeholder="Search posts by text..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button className="fm-search-btn" type="submit">Search</button>
          {search && (
            <button className="fm-clear-btn" type="button" onClick={() => { setSearch(''); fetchPosts(1, ''); }}>
              Clear
            </button>
          )}
        </form>

        <p className="fm-count">{total} post{total !== 1 ? 's' : ''} found</p>

        {/* Error state */}
        {fetchError && (
          <div className="fm-fetch-error">
            <span className="material-icons" style={{ fontSize: 18, marginRight: 8, verticalAlign: 'middle' }}>error_outline</span>
            {fetchError}
            <button className="fm-retry-btn" onClick={() => fetchPosts(1, search)}>Retry</button>
          </div>
        )}

        {/* Posts table */}
        {loading ? (
          <div className="fm-loading">Loading posts...</div>
        ) : posts.length === 0 ? (
          <div className="fm-empty">No posts found.</div>
        ) : (
          <div className="fm-posts">
            {posts.map(post => (
              <div key={post._id} className={`fm-post-card${post.isDeleted ? ' fm-post-removed' : ''}`}>
                {post.isDeleted ? (
                  <div className="fm-tombstone">
                    <span className="material-icons fm-tombstone-icon">block</span>
                    <div>
                      <div className="fm-tombstone-title">Post Removed by Admin</div>
                      <div className="fm-tombstone-reason">Reason: <strong>{post.deletedReason}</strong></div>
                    </div>
                  </div>
                ) : (
                  <>
                  {/* Post header */}
                  <div className="fm-post-header">
                    <div className="fm-post-author">
                      <div className="fm-avatar">
                        {post.userId?.profilePhoto
                          ? <img src={post.userId.profilePhoto} alt="" className="fm-avatar-img" />
                          : <span>{(post.userId?.username || 'U')[0].toUpperCase()}</span>
                        }
                      </div>
                      <div>
                        <span className="fm-username">{post.userId?.username || 'Unknown'}</span>
                        {post.isAdminPost && <span className="fm-admin-badge" style={{marginLeft:6}}>Admin</span>}
                        <span className="fm-time">{timeAgo(post.createdAt)}</span>
                      </div>
                    </div>
                    <div className="fm-post-actions">
                      <button
                        className={`fm-like-btn${post.likedByMe ? ' fm-liked' : ''}`}
                        onClick={() => handleLikePost(post._id)}
                        title={post.likedByMe ? 'Unlike' : 'Like'}
                      >
                        <span className="material-icons" style={{fontSize:'15px',verticalAlign:'middle',marginRight:'4px'}}>
                          {post.likedByMe ? 'favorite' : 'favorite_border'}
                        </span>
                        {post.likeCount || 0}
                      </button>
                      <span className="fm-badge"><span className="material-icons" style={{fontSize:'13px',verticalAlign:'middle'}}>chat_bubble_outline</span> {post.commentCount}</span>
                      <button
                        className="fm-expand-btn"
                        onClick={() => setExpandedPost(expandedPost?._id === post._id ? null : post)}
                      >
                        <span className="material-icons" style={{fontSize:'14px',verticalAlign:'middle',marginRight:'4px'}}>{expandedPost?._id === post._id ? 'expand_less' : 'expand_more'}</span>
                        {expandedPost?._id === post._id ? 'Collapse' : 'View Comments'}
                      </button>
                      <button className="fm-delete-btn" onClick={() => openDeleteModal(post._id)}>
                        <span className="material-icons" style={{fontSize:'14px',verticalAlign:'middle',marginRight:'4px'}}>delete_outline</span>
                        Delete Post
                      </button>
                    </div>
                  </div>

                  {/* Post content */}
                  {post.text && <p className="fm-post-text">{post.text}</p>}
                  {post.mediaUrl && post.mediaType === 'image' && (
                    <div className="fm-post-img-wrap" onClick={() => setLightbox(post.mediaUrl)}>
                      <img src={post.mediaUrl} alt="post media" className="fm-post-img" />
                      <div className="fm-post-img-expand">
                        <span className="material-icons">open_in_full</span>
                        Tap to expand
                      </div>
                    </div>
                  )}
                  {post.mediaUrl && post.mediaType === 'video' && (
                    <video src={post.mediaUrl} controls className="fm-post-video" />
                  )}

                  {/* Comments (expanded) */}
                  {expandedPost?._id === post._id && (
                    <div className="fm-comments">
                      <div className="fm-comments-header">
                        <h4 className="fm-comments-title">Comments ({expandedPost.comments?.length || 0})</h4>
                        <button className="fm-reply-btn" onClick={() => setReplyPost(post)}>
                          <span className="material-icons" style={{ fontSize: 14, marginRight: 4, verticalAlign: 'middle' }}>add_comment</span>
                          Add Comment
                        </button>
                      </div>
                      {(!expandedPost.comments || expandedPost.comments.length === 0) ? (
                        <p className="fm-no-comments">No comments yet.</p>
                      ) : (
                        expandedPost.comments.map(c => (
                          <div key={c._id} className={`fm-comment${c.isAdmin ? ' fm-comment-admin' : ''}`}>
                            <div className="fm-comment-author">
                              <strong>{c.userId?.username || 'User'}</strong>
                              {c.isAdmin && <span className="fm-admin-badge">Admin</span>}
                              <span className="fm-time">{timeAgo(c.createdAt)}</span>
                            </div>
                            <p className="fm-comment-text">{c.text}</p>
                            <div className="fm-comment-footer">
                              <button
                                className="fm-reply-comment-btn"
                                onClick={() => {
                                  setReplyComment(replyComment?.commentId === c._id ? null : { postId: post._id, commentId: c._id });
                                  setReplyText('');
                                }}
                              >
                                <span className="material-icons" style={{fontSize:'13px',verticalAlign:'middle',marginRight:'3px'}}>reply</span>
                                Reply
                              </button>
                              <button
                                className="fm-delete-comment-btn"
                                onClick={() => openDeleteModal(post._id, c._id)}
                              >
                                <span className="material-icons" style={{fontSize:'13px',verticalAlign:'middle',marginRight:'3px'}}>delete_outline</span>
                                Delete
                              </button>
                            </div>

                            {/* Inline reply input */}
                            {replyComment?.commentId === c._id && (
                              <div className="fm-inline-reply">
                                <input
                                  className="fm-inline-reply-input"
                                  placeholder="Write admin reply..."
                                  value={replyText}
                                  onChange={e => setReplyText(e.target.value)}
                                  maxLength={500}
                                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleReplyToComment(post._id, c._id)}
                                  autoFocus
                                />
                                <button
                                  className="fm-inline-reply-send"
                                  disabled={!replyText.trim() || replyLoading}
                                  onClick={() => handleReplyToComment(post._id, c._id)}
                                >
                                  {replyLoading ? '...' : <span className="material-icons" style={{fontSize:16}}>send</span>}
                                </button>
                                <button className="fm-inline-reply-cancel" onClick={() => { setReplyComment(null); setReplyText(''); }}>
                                  <span className="material-icons" style={{fontSize:16}}>close</span>
                                </button>
                              </div>
                            )}

                            {/* Replies */}
                            {c.replies?.length > 0 && (
                              <div className="fm-replies">
                                {c.replies.map(r => (
                                  <div key={r._id} className={`fm-reply${r.isAdmin ? ' fm-reply-admin' : ''}`}>
                                    <div className="fm-reply-author">
                                      <strong>{r.userId?.username || 'User'}</strong>
                                      {r.isAdmin && <span className="fm-admin-badge">Admin</span>}
                                      <span className="fm-time">{timeAgo(r.createdAt)}</span>
                                    </div>
                                    <p className="fm-reply-text">{r.text}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="fm-pagination">
            <button disabled={page <= 1} onClick={() => fetchPosts(page - 1, search)}>← Prev</button>
            <span>Page {page} of {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => fetchPosts(page + 1, search)}>Next →</button>
          </div>
        )}
      </div>

      {/* Delete reason modal */}
      <DeleteReasonModal
        visible={deleteModal.visible}
        target={deleteModal.commentId ? 'comment' : 'post'}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteModal({ visible: false, postId: null, commentId: null })}
      />

      {/* Admin create post modal */}
      <AdminCreatePostModal
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
        onPosted={handlePosted}
      />

      {/* Admin reply modal */}
      <AdminReplyModal
        visible={!!replyPost}
        post={replyPost}
        onClose={() => setReplyPost(null)}
        onCommented={handleCommented}
      />

      {/* Lightbox */}
      {lightbox && (
        <div className="fm-lightbox-overlay" onClick={() => setLightbox(null)}>
          <button className="fm-lightbox-close" onClick={() => setLightbox(null)}>
            <span className="material-icons">close</span>
          </button>
          <img
            src={lightbox}
            alt="fullscreen"
            className="fm-lightbox-img"
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

export default ForumModeration;
