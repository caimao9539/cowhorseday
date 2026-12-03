const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const GITHUB_OWNER = 'caimao9539';
const GITHUB_REPO = 'cowhorseday';

/**
 * 比较两个语义化版本号 (如 "1.2.0" vs "1.1.9")
 * @returns {number} 1 表示 a > b，-1 表示 a < b，0 表示相等
 */
function compareSemver(a, b) {
  const clean = (v) => String(v || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map(Number);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = Number.isFinite(pa[i]) ? pa[i] : 0;
    const nb = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CowHorseDay-Updater',
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 检查 GitHub 最新版本（优先 Releases，无 Release 时回退读取 main 分支 package.json）
 * @param {string} currentVersion
 */
async function checkForUpdates(currentVersion) {
  const repoRoot = path.resolve(__dirname, '../..');
  const canGitPull = fs.existsSync(path.join(repoRoot, '.git'));
  const releaseApi = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
  const rawPkgUrl = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/package.json`;
  const fallbackPage = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;

  try {
    const rel = await fetchJsonWithTimeout(releaseApi);
    const latestVersion = String(rel.tag_name || '').replace(/^v/i, '');
    const exeAsset = Array.isArray(rel.assets)
      ? rel.assets.find((a) => a.name && a.name.toLowerCase().endsWith('.exe'))
      : null;

    return {
      ok: true,
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      notes: rel.body || '',
      releaseUrl: rel.html_url || fallbackPage,
      downloadUrl: exeAsset?.browser_download_url || rel.html_url || fallbackPage,
      canGitPull,
      source: 'release',
    };
  } catch (err) {
    // 若仓库尚未创建 Release (404)，回退检查 main 分支 package.json
    if (err.status === 404) {
      try {
        const pkg = await fetchJsonWithTimeout(rawPkgUrl);
        const latestVersion = String(pkg.version || currentVersion);
        return {
          ok: true,
          currentVersion,
          latestVersion,
          hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
          notes: '检测到 GitHub 主分支有新版本提交。',
          releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`,
          downloadUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`,
          canGitPull,
          source: 'branch',
        };
      } catch (fallbackErr) {
        return {
          ok: false,
          currentVersion,
          hasUpdate: false,
          canGitPull,
          error: fallbackErr.message || '网络请求失败',
        };
      }
    }
    return {
      ok: false,
      currentVersion,
      hasUpdate: false,
      canGitPull,
      error: err.message || '检查更新失败',
    };
  }
}

/**
 * 在源码运行模式下执行 git pull 更新代码
 */
function applyGitUpdate() {
  const repoRoot = path.resolve(__dirname, '../..');
  return new Promise((resolve) => {
    if (!fs.existsSync(path.join(repoRoot, '.git'))) {
      resolve({ ok: false, error: '当前不是 Git 源码目录，请前往 GitHub 下载安装包更新。' });
      return;
    }
    execFile('git', ['pull', '--ff-only', 'origin', 'main'], { cwd: repoRoot }, (err, stdout, stderr) => {
      if (err) {
        resolve({ ok: false, error: (stderr || err.message || 'git pull 失败').trim() });
        return;
      }
      resolve({ ok: true, output: (stdout || '').trim() });
    });
  });
}

module.exports = {
  compareSemver,
  checkForUpdates,
  applyGitUpdate,
};
