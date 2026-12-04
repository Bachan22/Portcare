/* ===== PortSync API Client ===== */
window.API_BASE = window.API_BASE || '';

var loaderTimeout = null;

function showLoader() {
  var bar = document.getElementById('loader');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'loader';
    bar.style.cssText = 'position:fixed;top:0;left:0;height:3px;background:var(--ok,#2f7f78);width:0;transition:width .2s ease-in-out;z-index:99999;pointer-events:none;';
    document.body.appendChild(bar);
  }
  clearTimeout(loaderTimeout);
  bar.style.opacity = '1';
  bar.style.width = '35%';
}

function finishLoader() {
  var bar = document.getElementById('loader');
  if (!bar) return;
  bar.style.width = '100%';
  loaderTimeout = setTimeout(function() {
    bar.style.opacity = '0';
    bar.style.width = '0';
  }, 300);
}

var API = {
  async request(path, options = {}) {
    showLoader();
    try {
      const url = (window.API_BASE || '') + path;
      const headers = {
        'Accept': 'application/json',
        ...(options.headers || {})
      };

      if (window.AUTH_TOKEN) {
        headers['Authorization'] = 'Bearer ' + window.AUTH_TOKEN;
      }
      if (window.CURRENT_ROLE) {
        headers['x-user-role'] = window.CURRENT_ROLE;
      }

      if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(options.body);
      }

      const res = await fetch(url, { credentials: 'same-origin', ...options, headers });
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await res.json() : await res.text();

      if (!res.ok) {
        const errorMsg = (data && data.error) ? data.error : (res.statusText || 'Request failed');
        const err = new Error(errorMsg);
        err.status = res.status;
        err.data = data;
        throw err;
      }

      return data;
    } finally {
      finishLoader();
    }
  },

  get(path) {
    return this.request(path, { method: 'GET' });
  },

  post(path, body) {
    return this.request(path, { method: 'POST', body });
  },

  patch(path, body) {
    return this.request(path, { method: 'PATCH', body });
  },

  delete(path) {
    return this.request(path, { method: 'DELETE' });
  }
};
