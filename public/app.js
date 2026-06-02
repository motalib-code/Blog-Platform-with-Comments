(() => {
  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');
  const $navUser = document.getElementById('navUser');
  const $btnLogin = document.getElementById('btnLogin');
  const $btnRegister = document.getElementById('btnRegister');
  const $btnLogout = document.getElementById('btnLogout');
  const $btnNewPost = document.getElementById('btnNewPost');
  const $brandHome = document.getElementById('brandHome');

  const state = {
    user: null,
    token: null,
    view: { name: 'list', params: {} },
  };

  // ----- persistence -----
  const STORAGE_KEY = 'inkwell.session.v1';
  function loadSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const { token, user } = JSON.parse(raw);
      if (token && user) {
        state.token = token;
        state.user = user;
      }
    } catch (_) { /* ignore */ }
  }
  function saveSession() {
    if (state.token && state.user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: state.token, user: state.user }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  // ----- helpers -----
  function escapeHTML(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }
  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }
  function showToast(message, kind = 'info') {
    $toast.textContent = message;
    $toast.classList.remove('hidden');
    $toast.style.background = kind === 'error' ? '#b3261e' : kind === 'success' ? '#2e7d32' : '#1c1b1a';
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => $toast.classList.add('hidden'), 2800);
  }
  function updateNav() {
    if (state.user) {
      $navUser.textContent = `Hi, ${state.user.username}`;
      $navUser.classList.remove('hidden');
      $btnLogin.classList.add('hidden');
      $btnRegister.classList.add('hidden');
      $btnLogout.classList.remove('hidden');
      $btnNewPost.classList.remove('hidden');
    } else {
      $navUser.classList.add('hidden');
      $btnLogin.classList.remove('hidden');
      $btnRegister.classList.remove('hidden');
      $btnLogout.classList.add('hidden');
      $btnNewPost.classList.add('hidden');
    }
  }

  // ----- api -----
  async function api(path, { method = 'GET', body, auth = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const isJSON = res.headers.get('content-type')?.includes('application/json');
    const data = isJSON ? await res.json() : await res.text();
    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // ----- routing -----
  function navigate(view, params = {}) {
    state.view = { name: view, params };
    render();
  }

  function render() {
    updateNav();
    switch (state.view.name) {
      case 'list': return renderList();
      case 'post': return renderPost(state.view.params.id);
      case 'form': return renderForm(state.view.params);
      case 'auth': return renderAuth(state.view.params.mode);
      default: return renderList();
    }
  }

  // ----- list view -----
  async function renderList() {
    $app.innerHTML = '';
    const tpl = document.getElementById('tmpl-list');
    $app.appendChild(tpl.content.cloneNode(true));

    try {
      const { posts } = await api('/api/posts');
      const $list = document.getElementById('postList');
      const $empty = document.getElementById('emptyState');
      const $count = document.getElementById('postCount');
      $count.textContent = `${posts.length} post${posts.length === 1 ? '' : 's'}`;
      if (posts.length === 0) {
        $empty.classList.remove('hidden');
        return;
      }
      const itemTpl = document.getElementById('tmpl-post-item');
      for (const post of posts) {
        const node = itemTpl.content.cloneNode(true);
        node.querySelector('.post-title').textContent = post.title;
        node.querySelector('.post-meta').textContent =
          `by ${post.author.username} • ${formatDate(post.createdAt)} • ${post.commentCount} comment${post.commentCount === 1 ? '' : 's'}`;
        const excerpt = post.content.length > 220 ? post.content.slice(0, 220) + '…' : post.content;
        node.querySelector('.post-excerpt').textContent = excerpt;
        node.querySelector('.btn-open').addEventListener('click', () => navigate('post', { id: post.id }));
        $list.appendChild(node);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // ----- post detail -----
  async function renderPost(id) {
    $app.innerHTML = '';
    const tpl = document.getElementById('tmpl-post');
    $app.appendChild(tpl.content.cloneNode(true));

    document.querySelector('.btn-back').addEventListener('click', () => navigate('list'));

    try {
      const { post } = await api(`/api/posts/${id}`);
      document.querySelector('.post-full-title').textContent = post.title;
      document.querySelector('.post-meta-full').textContent =
        `by ${post.author.username} • ${formatDate(post.createdAt)}` +
        (post.updatedAt && post.updatedAt !== post.createdAt ? ` • updated ${formatDate(post.updatedAt)}` : '');
      document.querySelector('.post-body').textContent = post.content;

      if (post.isOwner) {
        const $owner = document.getElementById('ownerActions');
        $owner.classList.remove('hidden');
        document.getElementById('btnEditPost').addEventListener('click', () =>
          navigate('form', { mode: 'edit', id: post.id, title: post.title, content: post.content })
        );
        document.getElementById('btnDeletePost').addEventListener('click', async () => {
          if (!confirm('Delete this post? This cannot be undone.')) return;
          try {
            await api(`/api/posts/${post.id}`, { method: 'DELETE', auth: true });
            showToast('Post deleted', 'success');
            navigate('list');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }

      setupComments(post.id);
    } catch (err) {
      showToast(err.message, 'error');
      navigate('list');
    }
  }

  function setupComments(postId) {
    const $form = document.getElementById('commentForm');
    const $input = document.getElementById('commentInput');
    const $counter = document.getElementById('commentCounter');
    const $list = document.getElementById('commentList');
    const $empty = document.getElementById('commentsEmpty');
    const $count = document.getElementById('commentCount');
    const $prompt = document.getElementById('commentLoginPrompt');

    $input.addEventListener('input', () => {
      $counter.textContent = `${$input.value.length} / 2000`;
    });

    if (state.user) {
      $form.classList.remove('hidden');
      $form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const content = $input.value.trim();
        if (!content) return;
        try {
          await api(`/api/posts/${postId}/comments`, {
            method: 'POST', auth: true, body: { content },
          });
          $input.value = '';
          $counter.textContent = '0 / 2000';
          showToast('Comment posted', 'success');
          await loadComments();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } else {
      $prompt.classList.remove('hidden');
      document.getElementById('commentLoginLink').addEventListener('click', (e) => {
        e.preventDefault();
        navigate('auth', { mode: 'login', next: { name: 'post', id: postId } });
      });
    }

    loadComments();

    async function loadComments() {
      try {
        const { comments } = await api(`/api/posts/${postId}/comments`);
        $count.textContent = String(comments.length);
        $list.innerHTML = '';
        if (comments.length === 0) {
          $empty.classList.remove('hidden');
          return;
        }
        $empty.classList.add('hidden');
        const itemTpl = document.getElementById('tmpl-comment-item');
        for (const c of comments) {
          const node = itemTpl.content.cloneNode(true);
          node.querySelector('.comment-author').textContent = c.author.username;
          node.querySelector('.comment-time').textContent = formatDate(c.createdAt);
          node.querySelector('.comment-content').textContent = c.content;

          if (c.isOwner) {
            const $ownerActions = node.querySelector('.comment-owner-actions');
            $ownerActions.classList.remove('hidden');
            $ownerActions.querySelector('.btn-edit-comment').addEventListener('click', () => {
              const next = prompt('Edit your comment:', c.content);
              if (next == null) return;
              const trimmed = next.trim();
              if (!trimmed) return;
              api(`/api/posts/${postId}/comments/${c.id}`, {
                method: 'PUT', auth: true, body: { content: trimmed },
              })
                .then(() => { showToast('Comment updated', 'success'); return loadComments(); })
                .catch((err) => showToast(err.message, 'error'));
            });
            $ownerActions.querySelector('.btn-delete-comment').addEventListener('click', () => {
              if (!confirm('Delete this comment?')) return;
              api(`/api/posts/${postId}/comments/${c.id}`, { method: 'DELETE', auth: true })
                .then(() => { showToast('Comment deleted', 'success'); return loadComments(); })
                .catch((err) => showToast(err.message, 'error'));
            });
          }
          $list.appendChild(node);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  }

  // ----- post form (create/edit) -----
  function renderForm({ mode = 'create', id, title: t = '', content: c = '', next } = {}) {
    $app.innerHTML = '';
    const tpl = document.getElementById('tmpl-form');
    $app.appendChild(tpl.content.cloneNode(true));
    document.getElementById('formTitle').textContent = mode === 'edit' ? 'Edit post' : 'Write a new post';
    const $title = document.getElementById('postTitle');
    const $content = document.getElementById('postContent');
    const $counter = document.getElementById('contentCounter');
    $title.value = t;
    $content.value = c;
    const updateCount = () => { $counter.textContent = `${$content.value.length} / 20000`; };
    updateCount();
    $content.addEventListener('input', updateCount);
    document.querySelector('.btn-cancel').addEventListener('click', () => {
      if (mode === 'edit' && id) navigate('post', { id });
      else navigate('list');
    });
    document.getElementById('postForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = $title.value.trim();
      const content = $content.value.trim();
      if (!title || !content) {
        showToast('Title and content are required', 'error');
        return;
      }
      const submitBtn = document.getElementById('submitPostBtn');
      submitBtn.disabled = true;
      try {
        if (mode === 'edit') {
          const { post } = await api(`/api/posts/${id}`, {
            method: 'PUT', auth: true, body: { title, content },
          });
          showToast('Post updated', 'success');
          navigate('post', { id: post.id });
        } else {
          const { post } = await api('/api/posts', {
            method: 'POST', auth: true, body: { title, content },
          });
          showToast('Post published', 'success');
          navigate('post', { id: post.id });
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  // ----- auth view -----
  function renderAuth({ mode = 'login', next } = {}) {
    $app.innerHTML = '';
    const tpl = document.getElementById('tmpl-auth');
    $app.appendChild(tpl.content.cloneNode(true));
    const $title = document.getElementById('authTitle');
    const $submit = document.getElementById('authSubmitBtn');
    const $switch = document.getElementById('authSwitch');
    const $usernameLabel = document.getElementById('authUsernameLabel');
    const $username = document.getElementById('authUsername');
    const $identifierLabel = document.getElementById('authIdentifierLabel');
    const $identifier = document.getElementById('authIdentifier');
    const $password = document.getElementById('authPassword');

    if (mode === 'register') {
      $title.textContent = 'Create your account';
      $submit.textContent = 'Register';
      $usernameLabel.classList.remove('hidden');
      $username.required = true;
      $identifierLabel.textContent = 'Email';
      $switch.innerHTML = `Already have an account? <a href="#" id="authSwitchLink">Log in</a>`;
    } else {
      $title.textContent = 'Welcome back';
      $submit.textContent = 'Login';
      $identifierLabel.textContent = 'Username or email';
      $switch.innerHTML = `New here? <a href="#" id="authSwitchLink">Create an account</a>`;
    }
    document.getElementById('authSwitchLink').addEventListener('click', (e) => {
      e.preventDefault();
      navigate('auth', { mode: mode === 'login' ? 'register' : 'login', next });
    });

    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $submit.disabled = true;
      try {
        let payload;
        if (mode === 'register') {
          payload = { username: $username.value.trim(), email: $identifier.value.trim(), password: $password.value };
        } else {
          payload = { identifier: $identifier.value.trim(), password: $password.value };
        }
        const data = await api('/api/auth/' + (mode === 'register' ? 'register' : 'login'), {
          method: 'POST', body: payload,
        });
        state.token = data.token;
        state.user = data.user;
        saveSession();
        showToast(mode === 'register' ? `Welcome, ${data.user.username}!` : `Logged in as ${data.user.username}`, 'success');
        if (next && next.name) navigate(next.name, next);
        else navigate('list');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        $submit.disabled = false;
      }
    });
  }

  // ----- nav handlers -----
  $btnLogin.addEventListener('click', () => navigate('auth', { mode: 'login' }));
  $btnRegister.addEventListener('click', () => navigate('auth', { mode: 'register' }));
  $btnLogout.addEventListener('click', () => {
    state.token = null;
    state.user = null;
    saveSession();
    showToast('Logged out');
    navigate('list');
  });
  $btnNewPost.addEventListener('click', () => navigate('form', { mode: 'create' }));
  $brandHome.addEventListener('click', () => navigate('list'));
  $brandHome.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') navigate('list'); });

  // ----- boot -----
  loadSession();
  render();
})();
