import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, editorHref, gitConfig } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="docs-mark">
          <span className="docs-mark__ps" aria-hidden>
            Ps
          </span>
          <span>{appName}</span>
        </span>
      ),
      url: '/',
    },
    links: [
      {
        type: 'main',
        text: 'Open editor',
        url: editorHref,
        external: true,
      },
    ],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
