import { chromeLauncher, defaultReporter } from '@web/test-runner';

function customReporter() {
  return {
    async reportTestFileResults({ logger, sessionsForTestFile }) {
      sessionsForTestFile.forEach((session) => {
        if (session.testResults && session.testResults.tests) {
          session.testResults.tests.forEach((test) => {
            if (!test.passed && !test.skipped) {
              logger.log(test);
            }
          });
        }
      });
    },
  };
}

// Headless Chrome only renders the tab in front. Rendering-dependent tests call
// executeServerCommand('bring-to-front'); serial scheduling keeps another file
// from stealing focus while their rendering or image decoding is pending.
function bringToFront() {
  return {
    name: 'bring-to-front',
    async executeCommand({ command, session }) {
      if (command !== 'bring-to-front') return undefined;
      await session.browser.getPage?.(session.id)?.bringToFront();
      return true;
    },
  };
}

// CI runners have no GPU, and newer Chrome no longer falls back to software WebGL
// on its own, so getContext('webgl') returns null. Opt in to SwiftShader there;
// the "unsafe" risk applies to browsing untrusted sites, not local test files.
const browsers = process.env.CI
  ? [chromeLauncher({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } })]
  : undefined;

export default {
  nodeResolve: true,
  concurrency: 1,
  ...(browsers && { browsers }),
  plugins: [bringToFront()],
  coverageConfig: {
    exclude: [
      '**/mocks/**',
      '**/node_modules/**',
      '**/test/**',
      '**/deps/**',
    ],
  },
  reporters: [
    defaultReporter({ reportTestResults: true, reportTestProgress: true }),
    customReporter(),
  ],
  testRunnerHtml: (testFramework) => `
    <html>
      <head>
        <script type='module'>
          // This must precede the test framework: importing scripts.js starts loadPage() at module
          // scope, and individual test hooks are too late to prevent the production bootstrap.
          window.isTestEnv = true;

          const oldFetch = window.fetch;
          window.fetch = async (resource, options) => {
            if (!resource.startsWith('/') && !resource.startsWith('http://localhost')) {
              console.error(
                '** fetch request for an external resource is disallowed in unit tests, please find a way to mock! https://github.com/orgs/adobecom/discussions/814#discussioncomment-6060759 provides guidance on how to fix the issue.',
                resource
              );
            }
            return oldFetch.call(window, resource, options);
          };
          
          const oldXHROpen = XMLHttpRequest.prototype.open;
          XMLHttpRequest.prototype.open = async function (...args) {
            let [method, url, asyn] = args;
            if (!resource.startsWith('/') && url.startsWith('http://localhost')) {
              console.error(
                '** XMLHttpRequest request for an external resource is disallowed in unit tests, please find a way to mock! https://github.com/orgs/adobecom/discussions/814#discussioncomment-6060759 provides guidance on how to fix the issue.',
                url
              );
            }
            return oldXHROpen.apply(this, args);
          };

          const observer = new MutationObserver((mutationsList, observer) => {
            for(let mutation of mutationsList) {
              if (mutation.type === 'childList') {
                for(let node of mutation.addedNodes) {
                  if(node.nodeName === 'SCRIPT' && node.src && !node.src.startsWith('http://localhost')) {
                    console.error(
                      '** An external 3rd script has been added. This is disallowed in unit tests, please find a way to mock! https://github.com/orgs/adobecom/discussions/814#discussioncomment-6060891 provides guidance on how to fix the issue.',
                      node.src
                    );
                  }
                }
              }
            }
          });
          observer.observe(document.head, { childList: true });
        </script>
      </head>
      <body>
        <script type='module' src='${testFramework}'></script>
      </body>
    </html>`,
};
