import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MANIFEST = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'android',
  'app',
  'src',
  'main',
  'AndroidManifest.xml'
);

const OAUTH_SCHEME = 'br.com.tronodesangue.app';
const OAUTH_HOST = 'oauth';
const OAUTH_PATH_PREFIX = '/callback';

export function patchAndroidManifest(xml) {
  let out = xml;

  // Enforce usesCleartextTraffic="false" on <application>
  out = out.replace(/<application\b([^>]*)>/, (full, attrs) => {
    if (/android:usesCleartextTraffic\s*=/.test(attrs)) {
      return full.replace(/android:usesCleartextTraffic\s*=\s*"[^"]*"/, 'android:usesCleartextTraffic="false"');
    }
    return `<application${attrs} android:usesCleartextTraffic="false">`;
  });

  // Ensure INTERNET permission exists
  if (!/android\.permission\.INTERNET/.test(out)) {
    out = out.replace(
      /<\/manifest>/,
      '    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>'
    );
  }

  // Ensure MainActivity uses launchMode="singleTask" and has OAuth deep-link intent-filter
  const activityRegex = /(<activity\b[^>]*android:name="\.MainActivity"[^>]*>)([\s\S]*?)(<\/activity>)/;
  if (!activityRegex.test(out)) {
    throw new Error('Activity .MainActivity não encontrada no AndroidManifest.xml');
  }

  out = out.replace(activityRegex, (full, openTag, body, closeTag) => {
    let nextOpen = openTag;
    if (/android:launchMode\s*=/.test(nextOpen)) {
      nextOpen = nextOpen.replace(/android:launchMode\s*=\s*"[^"]*"/, 'android:launchMode="singleTask"');
    } else {
      nextOpen = nextOpen.replace(/>$/, ' android:launchMode="singleTask">');
    }

    let nextBody = body;
    if (!nextBody.includes(`android:scheme="${OAUTH_SCHEME}"`)) {
      const intentFilter = [
        '',
        '            <intent-filter>',
        '                <action android:name="android.intent.action.VIEW" />',
        '                <category android:name="android.intent.category.DEFAULT" />',
        '                <category android:name="android.intent.category.BROWSABLE" />',
        `                <data android:scheme="${OAUTH_SCHEME}" android:host="${OAUTH_HOST}" android:pathPrefix="${OAUTH_PATH_PREFIX}" />`,
        '            </intent-filter>',
        ''
      ].join('\n');
      nextBody = nextBody + intentFilter;
    }

    return nextOpen + nextBody + closeTag;
  });

  return out;
}

export function patchAndroidStyles(xml) {
  let out = String(xml || '');
  const applyDarkItems = (body) => {
    let b = body;
    const ensureItem = (attrName, value) => {
      const re = new RegExp(`(<item\\s+name="${attrName}"[^>]*>)([\\s\\S]*?)(<\\/item>)`);
      if (re.test(b)) {
        b = b.replace(re, `$1${value}$3`);
      } else {
        b = b + `\n        <item name="${attrName}">${value}</item>`;
      }
    };
    ensureItem('android:statusBarColor', '#0c1220');
    ensureItem('android:navigationBarColor', '#0c1220');
    ensureItem('android:windowLightStatusBar', 'false');
    return b;
  };

  out = out.replace(/(<style\b[^>]*name="AppTheme(?:\.NoActionBar)?"[^>]*>)([\s\S]*?)(<\/style>)/g,
    (full, openTag, body, closeTag) => openTag + applyDarkItems(body) + closeTag
  );
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const manifestPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_MANIFEST;
  if (!fs.existsSync(manifestPath)) {
    console.error('AndroidManifest.xml não encontrado em:', manifestPath);
    process.exit(1);
  }
  const current = fs.readFileSync(manifestPath, 'utf8');
  const updated = patchAndroidManifest(current);
  fs.writeFileSync(manifestPath, updated, 'utf8');
  console.log('AndroidManifest.xml atualizado com cleartext=false e deep link OAuth.');

  const stylesPath = path.resolve(path.dirname(manifestPath), 'res', 'values', 'styles.xml');
  if (fs.existsSync(stylesPath)) {
    const curStyles = fs.readFileSync(stylesPath, 'utf8');
    const nextStyles = patchAndroidStyles(curStyles);
    fs.writeFileSync(stylesPath, nextStyles, 'utf8');
    console.log('styles.xml atualizado com StatusBar escura (#0c1220) e ícones claros.');
  }
}
