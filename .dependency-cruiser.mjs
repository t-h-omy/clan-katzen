/** Layers from docs/architecture/ARCHITECTURE.md. Imports point down only. */
const game = (names) => `^src/game/(${names})/`;
const forbid = (name, from, to) => ({
  name,
  severity: 'error',
  from: { path: from },
  to: { path: to },
});
const adapters = 'presentation|persistence';

export default {
  forbidden: [
    { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
    { name: 'no-unresolved', severity: 'error', from: {}, to: { couldNotResolve: true } },
    forbid('core-is-the-floor', game('core'), `^src/(?!game/core/)`),
    forbid('world-uses-core', game('world'), `^src/(?!game/(core|world)/)`),
    forbid('ai-uses-world-core', game('ai'), `^src/(?!game/(core|world|ai)/)`),
    forbid(
      'systems-get-content-injected',
      game('systems'),
      `^src/(?!game/(core|world|ai|systems)/)`,
    ),
    forbid('content-uses-core', game('content'), `^src/(?!game/(core|content)/)`),
    forbid('balance-uses-core', game('balance'), `^src/(?!game/(core|balance)/)`),
    forbid('presentation-uses-core', game('presentation'), `^src/(?!game/(core|presentation)/)`),
    forbid('persistence-uses-core', game('persistence'), `^src/(?!game/(core|persistence)/)`),
    forbid('ui-uses-core-and-text', '^src/ui/', `^src/(app/|game/(systems|ai|world|${adapters})/)`),
    forbid('rules-stay-pure', game('core|world|ai|systems|content|balance'), 'node_modules'),
    forbid('phaser-only-in-presentation', '^src/(?!game/presentation/)', 'node_modules/phaser'),
    forbid('react-only-in-app-and-ui', '^src/game/', 'node_modules/(react|react-dom)/'),
    forbid('source-never-uses-tooling', '^src/', '^(tests|scripts)/'),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.dom.json' },
    enhancedResolveOptions: { extensions: ['.ts', '.tsx', '.js', '.mjs', '.json'] },
  },
};
