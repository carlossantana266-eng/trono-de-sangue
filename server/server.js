diff --git a/server/server.js b/server/server.js
index 8116349..369205d 100644
--- a/server/server.js
+++ b/server/server.js
@@ -1612,12 +1612,34 @@ function isAllowedOrigin(origin) {
   return false;
 }
 
+const APP_OAUTH_SCHEME = 'br.com.tronodesangue.app:';
+const APP_OAUTH_HOST = 'oauth';
+const APP_OAUTH_PATH = '/callback';
+
+function isAllowedReturnUrl(parsed) {
+  if (!parsed) return false;
+  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
+    return isAllowedOrigin(parsed.origin);
+  }
+  if (parsed.protocol === 'capacitor:' && parsed.hostname.toLowerCase() === 'localhost') {
+    return true;
+  }
+  if (
+    parsed.protocol === APP_OAUTH_SCHEME &&
+    parsed.hostname.toLowerCase() === APP_OAUTH_HOST &&
+    parsed.pathname === APP_OAUTH_PATH
+  ) {
+    return true;
+  }
+  return false;
+}
+
 function sanitizeReturnUrl(rawUrl) {
   const fallback = (ALLOWED_ORIGINS[0] || 'https://carlossantana266-eng.github.io') + '/trono-de-sangue/';
   if (!rawUrl) return fallback;
   try {
     const parsed = new URL(String(rawUrl));
-    if (isAllowedOrigin(parsed.origin)) {
+    if (isAllowedReturnUrl(parsed)) {
       parsed.hash = '';
       return parsed.toString();
     }
@@ -1872,7 +1894,12 @@ async function fetchOAuthProfile(providerKey, code, redirectUri) {
 function renderOAuthCallbackPage(payload, returnUrl) {
   const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
   const targetOrigin = (() => {
-    try { return new URL(returnUrl).origin; } catch (_) { return '*'; }
+    try {
+      const origin = new URL(returnUrl).origin;
+      return origin && origin !== 'null' ? origin : '';
+    } catch (_) {
+      return '';
+    }
   })();
   const fallbackHref = (() => {
     const base = returnUrl.split('#')[0];
@@ -1903,13 +1930,13 @@ function renderOAuthCallbackPage(payload, returnUrl) {
     '  var targetOrigin = ' + JSON.stringify(targetOrigin) + ';',
     '  var fallbackUrl = ' + JSON.stringify(fallbackHref) + ';',
     '  try {',
-    '    if (window.opener && !window.opener.closed) {',
+    '    if (targetOrigin && window.opener && !window.opener.closed) {',
     '      window.opener.postMessage(Object.assign({ type: "tds_oauth" }, data), targetOrigin);',
     '      setTimeout(function(){ window.close(); }, 250);',
     '      return;',
     '    }',
     '  } catch (e) {}',
-    '  setTimeout(function(){ window.location.replace(fallbackUrl); }, 350);',
+    '  setTimeout(function(){ window.location.replace(fallbackUrl); }, 250);',
     '})();',
     '</script></body></html>'
   ].join('');
