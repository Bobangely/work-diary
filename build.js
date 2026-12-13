// Inline src/ into dist/work-diary.html (single offline file).
const fs = require('fs');
const path = require('path');

const SCRIPT_ORDER = [
  'src/dates.js', 'src/holidays.js', 'src/sanitize.js', 'src/model.js', 'src/merge.js', 'src/insights.js',
  'src/summary.js', 'src/search.js', 'src/syncLogic.js', 'src/storage.js',
  'src/editor.js', 'src/ui/sound.js', 'src/ui/dom.js', 'src/ui/datepicker.js', 'src/ui/train.js', 'src/ui/extras.js', 'src/ui/calendar.js', 'src/ui/dayPanel.js',
  'src/ui/taskDetail.js', 'src/ui/tasksView.js', 'src/ui/summaryView.js',
  'src/ui/searchBox.js', 'src/ui/settings.js', 'src/ui/daynight.js', 'src/ui/app.js',
];

function build() {
  const root = __dirname;
  const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
  const partial = process.env.WD_PARTIAL === '1';
  const scripts = [];
  for (const p of SCRIPT_ORDER) {
    if (!fs.existsSync(path.join(root, p))) {
      if (partial) continue;
      throw new Error('Missing source file: ' + p);
    }
    scripts.push('// ---- ' + p + '\n' + read(p));
  }
  const js = scripts.join('\n;\n').replace(/<\/script/gi, '<\/script');
  const html = read('src/index.html')
    .replace('<!-- STYLES -->', () => '<style>\n' + read('src/styles.css') + '\n' + read('src/ui/daynight.css') + '\n</style>\n<style>\n' + read('fonts/fonts.css') + '</style>')
    .replace('<!-- SCRIPTS -->', () => '<script>\n' + js + '\n</script>');
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist/work-diary.html'), html);
  // the same page as the site's front door, so https://<user>.github.io/work-diary/ opens it directly
  fs.writeFileSync(path.join(root, 'dist/index.html'), html);
  return html.length;
}

if (require.main === module) {
  try {
    const n = build();
    console.log('Built dist/work-diary.html (' + n + ' chars)');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
module.exports = { SCRIPT_ORDER, build };
