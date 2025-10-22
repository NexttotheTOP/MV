(function () {
  'use strict';

  // --- Logging helpers -----------------------------------------------------
  function log() {
    try { console.log.apply(console, ['[m.vastgoed/chat]'].concat([].slice.call(arguments))); } catch (_) {}
  }
  function warn() {
    try { console.warn.apply(console, ['[m.vastgoed/chat]'].concat([].slice.call(arguments))); } catch (_) {}
  }
  function error() {
    try { console.error.apply(console, ['[m.vastgoed/chat]'].concat([].slice.call(arguments))); } catch (_) {}
  }

  // --- Constants -----------------------------------------------------------
  var WIDGET_SCRIPT_ID = 'mv-n8n-widget-script';
  var WIDGET_SRC = 'https://cdn.jsdelivr.net/gh/WayneSimpson/n8n-chatbot-template@ba944c3/chat-widget.js';
  var TYPING_STYLE_ID = 'mv-typing-indicator-style';

  // --- Configuration (must run BEFORE loading widget) ----------------------
  try {
    if (!window.ChatWidgetConfig) {
      window.ChatWidgetConfig = {
        webhook: {
          url: 'https://n8n.flowkify.com/webhook/54f47a54-be90-40f2-9887-e5cf364d305d/chat',
          route: 'general'
        },
        branding: {
          // Absolute logo URL hosted by you (GCS)
          logo: 'https://storage.googleapis.com/msgsndr/likaSTYW7uAN77WsqGCH/media/68f8b2ef8658972128f2b0af.png',
          name: 'm.vastgoed',
          welcomeText: 'Hi 👋, hoe kunnen we helpen?',
          responseTimeText: 'We antwoorden doorgaans meteen'
        },
        style: {
          primaryColor: '#e01926', // brand red
          secondaryColor: '#1f3aad', // brand blue
          position: 'right',
          backgroundColor: '#ffffff',
          fontColor: '#1f2937'
        }
      };
      log('Config initialized');
    } else {
      log('Config already present; keeping existing');
    }
  } catch (e) {
    error('Failed to initialize config', e);
  }

  // --- Inject typing indicator CSS ----------------------------------------
  function injectTypingCssOnce() {
    try {
      if (document.getElementById(TYPING_STYLE_ID)) return;
      var css = '' +
        '.typing-indicator{display:none;align-self:flex-start;background:#f3f4f6;color:#374151;padding:10px 12px;border-radius:12px;margin:8px 0;max-width:72%;box-shadow:0 1px 2px rgba(0,0,0,0.04)}' +
        '.typing-indicator .dots{display:inline-flex;gap:6px;align-items:center}' +
        '.typing-indicator .dot{width:6px;height:6px;border-radius:50%;background:#9ca3af;opacity:.35;animation:mv-typing-blink 1.2s infinite ease-in-out}' +
        '.typing-indicator .dot:nth-child(2){animation-delay:.15s}' +
        '.typing-indicator .dot:nth-child(3){animation-delay:.3s}' +
        '@keyframes mv-typing-blink{0%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-1px)}100%{opacity:.25;transform:translateY(0)}}';
      var style = document.createElement('style');
      style.id = TYPING_STYLE_ID;
      style.type = 'text/css';
      style.appendChild(document.createTextNode(css));
      (document.head || document.documentElement).appendChild(style);
      log('Typing CSS injected');
    } catch (e) {
      warn('Failed to inject typing CSS', e);
    }
  }

  // --- Typing indicator helper bound to widget DOM ------------------------
  function getMessagesEl() {
    return document.querySelector('.n8n-chat-widget .chat-messages');
  }
  function ensureTypingIndicator() {
    var messages = getMessagesEl();
    if (!messages) return null;
    var node = messages.querySelector('.typing-indicator');
    if (!node) {
      node = document.createElement('div');
      node.className = 'typing-indicator';
      node.setAttribute('aria-live', 'polite');
      node.innerHTML = '<span class="dots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></span>';
      messages.appendChild(node);
    }
    return node;
  }
  function scrollToBottomSafe() {
    try {
      var messages = getMessagesEl();
      if (messages) messages.scrollTop = messages.scrollHeight;
    } catch (_) {}
  }
  window.MVChatTyping = {
    show: function () {
      try {
        var node = ensureTypingIndicator();
        if (!node) return;
        node.style.display = 'inline-block';
        var messages = getMessagesEl();
        if (messages) messages.appendChild(node);
        setTimeout(function () {
          try {
            var m = getMessagesEl();
            if (m) m.appendChild(node);
            scrollToBottomSafe();
          } catch (_) {}
        }, 0);
        scrollToBottomSafe();
        log('typing: show');
      } catch (e) {
        warn('typing.show failed', e);
      }
    },
    hide: function () {
      try {
        var messages = getMessagesEl();
        if (!messages) return;
        var node = messages.querySelector('.typing-indicator');
        if (node) node.style.display = 'none';
        log('typing: hide');
      } catch (e) {
        warn('typing.hide failed', e);
      }
    }
  };

  // --- Patch fetch to enrich /chat requests and drive typing ---------------
  (function patchFetchOnce() {
    try {
      if (window.__MV_FETCH_PATCHED__) return;
      var originalFetch = window.fetch;
      if (typeof originalFetch !== 'function') {
        warn('fetch not available to patch');
        return;
      }
      window.fetch = function (url, opts) {
        try {
          if (
            typeof url === 'string' && /\/chat(?:$|[/?#])/.test(url) &&
            opts && typeof opts.body === 'string' && opts.body.length
          ) {
            var body = JSON.parse(opts.body);
            body.pageUrl = window.location.href;
            body.pageTitle = document.title;
            body.referrer = document.referrer || null;
            opts.body = JSON.stringify(body);
            if (window.MVChatTyping && typeof window.MVChatTyping.show === 'function') {
              window.MVChatTyping.show();
            }
            log('Injected page context');
          }
        } catch (e) {
          warn('Failed to inject page context', e);
        }
        var p = originalFetch.apply(this, arguments);
        try {
          if (typeof url === 'string' && /\/chat(?:$|[/?#])/.test(url) && p && typeof p.finally === 'function') {
            p.finally(function () {
              try {
                if (window.MVChatTyping && typeof window.MVChatTyping.hide === 'function') {
                  window.MVChatTyping.hide();
                }
              } catch (_) {}
            });
          }
        } catch (_) {}
        return p;
      };
      window.__MV_FETCH_PATCHED__ = true;
      log('Fetch patched');
    } catch (e) {
      error('Failed to patch fetch', e);
    }
  })();

  // --- First-open UX and DOM observers ------------------------------------
  function wireFirstOpenAndObservers() {
    var root = document.querySelector('.n8n-chat-widget');
    if (!root) return false;
    // Guard against double-wiring which can duplicate initial messages.
    if (root.getAttribute('data-mv-wired') === '1') return true;
    var toggle = root.querySelector('.chat-toggle');
    var messages = root.querySelector('.chat-messages');
    var newChatBtn = root.querySelector('.new-chat-btn');
    if (!toggle || !messages || !newChatBtn) return false;

    var initialMessages = [
      'Hey hoi! 👋',
      'Op basis van lokale vastgoeddata schat ik je woning in enkele minuten.',
      'Benieuwd naar de waarde van je woning?'
    ];
    var wired = false;

    // Remove blank messages; hide typing on real bot replies; keep typing pinned at bottom
    try {
      var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var m = mutations[i];
          m.addedNodes.forEach(function (node) {
            try {
              if (node && node.nodeType === 1 && node.classList && node.classList.contains('chat-message')) {
                var txt = (node.textContent || '').trim();
                if (!txt) {
                  node.remove();
                  return;
                }
                if (node.classList.contains('bot') && txt) {
                  if (window.MVChatTyping && typeof window.MVChatTyping.hide === 'function') {
                    window.MVChatTyping.hide();
                  }
                }
                var ti = messages.querySelector('.typing-indicator');
                if (ti && ti.style.display !== 'none') {
                  messages.appendChild(ti);
                }
              }
            } catch (_) {}
          });
        }
      });
      observer.observe(messages, { childList: true });
    } catch (e) {
      warn('Observer setup failed', e);
    }

    try {
      toggle.addEventListener('click', function onFirstOpen() {
        if (wired) return;
        try {
          initialMessages.forEach(function (text) {
            var m = document.createElement('div');
            m.className = 'chat-message bot';
            m.textContent = text;
            messages.appendChild(m);
          });
          log('Initial messages injected (no auto-start)');
        } catch (e) {
          error('Failed injecting initial messages', e);
        }
        wired = true;
      }, { once: true });
    } catch (e) {
      warn('Failed to wire first-open', e);
    }

    try { root.setAttribute('data-mv-wired', '1'); } catch (_) {}
    return true;
  }

  function pollWireUntilReady(timeoutMs) {
    if (timeoutMs === void 0) timeoutMs = 8000;
    var start = Date.now();
    var wired = false;
    var iv = setInterval(function () {
      if (wireFirstOpenAndObservers()) {
        wired = true;
        clearInterval(iv);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(iv);
        if (!wired) warn('Widget not detected within timeout');
      }
    }, 120);

    try {
      new MutationObserver(function () {
        if (!wired) wireFirstOpenAndObservers();
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
  }

  // --- Load widget script programmatically --------------------------------
  function loadWidgetScriptOnce() {
    if (document.getElementById(WIDGET_SCRIPT_ID)) {
      log('Widget script already present');
      return;
    }
    var s = document.createElement('script');
    s.id = WIDGET_SCRIPT_ID;
    s.src = WIDGET_SRC;
    s.defer = true;
    s.onload = function () { log('Widget script loaded'); };
    s.onerror = function (e) { error('Failed to load widget script', e); };
    (document.body || document.head || document.documentElement).appendChild(s);
  }

  // --- Bootstrap -----------------------------------------------------------
  function start() {
    injectTypingCssOnce();
    loadWidgetScriptOnce();
    pollWireUntilReady(8000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();


