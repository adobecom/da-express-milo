import { expect } from '@esm-bundle/chai';
import { getAdobeHomeRedirect } from '../../express/code/scripts/scripts.js';

describe('Adobe home redirect', () => {
  const cases = [
    ['print production', 'print.adobe.com', '/', false, 'cn', 'https://www.adobe.com/cn'],
    ['print stage', 'print.stage.adobe.com', '/', false, 'cn', 'https://www.stage.adobe.com/cn'],
    ['www production', 'www.adobe.com', '/', false, 'cn', 'https://www.adobe.com/cn'],
    ['color stage', 'color.stage.adobe.com', '/', false, 'cn', 'https://www.stage.adobe.com/cn'],
    ['AEM preview', 'mwpw-216399--express-print--adobecom.aem.page', '/', false, 'cn', ''],
    ['AEM live', 'mwpw-216399--express-print--adobecom.aem.live', '/', false, 'cn', ''],
    ['error page', 'print.adobe.com', '/missing', true, 'cn', ''],
    ['non-CN country', 'print.adobe.com', '/', false, 'us', ''],
    ['CN path', 'print.adobe.com', '/cn/express', false, 'cn', ''],
  ];

  cases.forEach(([name, hostname, pathname, isErrorPage, country, expected]) => {
    it(`handles ${name}`, () => {
      expect(getAdobeHomeRedirect(hostname, pathname, isErrorPage, country)).to.equal(expected);
    });
  });
});
