// Deterministic offline font mock for GitHub Actions CI builds (production Vercel builds use real Google Fonts).
module.exports = new Proxy(
  {},
  {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      return `/* latin */\n@font-face {\n  font-family: 'MockFont';\n  font-style: normal;\n  font-weight: 400 700;\n  font-display: swap;\n  src: url(https://fonts.gstatic.com/s/mock/v1/mock.woff2) format('woff2');\n}\n`;
    },
  }
);
