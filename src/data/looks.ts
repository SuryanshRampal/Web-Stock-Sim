// The colours and symbol of each company's files. Our own designs, not based on any real company.

import type { Look } from '../files/pages.ts'

export const looks: Record<string, Look> = {
  HDBCBANK: {
    colour: '#1f4d40',
    tint: '#eef3f0',
    mark: '<path d="M1 1h7.5v18H1zM11.5 1H19v7.5h-7.5zM11.5 11.5H19V19h-7.5z" fill="currentColor"/>',
  },
  ICIDIBANK: {
    colour: '#4b2d63',
    tint: '#f3eff6',
    mark: '<path d="M10 0.8 19.2 10 10 19.2 0.8 10zM10 6.2 6.2 10 10 13.8 13.8 10z" fill="currentColor" fill-rule="evenodd"/>',
  },
  TRCS: {
    colour: '#1f3a6b',
    tint: '#eef1f7',
    mark: '<path d="M1 1h18v5H1zM7.5 8h5v11h-5z" fill="currentColor"/>',
  },
  INFX: {
    colour: '#0f5a66',
    tint: '#ecf4f5',
    mark: '<path d="M1 10a5 5 0 0 1 9-3 5 5 0 1 1 0 6 5 5 0 0 1-9-3zM6 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM14 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" fill="currentColor" fill-rule="evenodd"/>',
  },
  RELIANZ: {
    colour: '#7a2e1d',
    tint: '#f8efec',
    mark: '<path d="M1 19V9l6 4V9l6 4V1h6v18z" fill="currentColor"/>',
  },
  ONGS: {
    colour: '#5c4a12',
    tint: '#f6f2e6',
    mark: '<path d="M10 0.8c4 5 6.4 8 6.4 11.6a6.4 6.4 0 0 1-12.8 0C3.6 8.8 6 5.8 10 0.8zM10 8.5c-1.7 2.2-2.6 3.3-2.6 4.5a2.6 2.6 0 0 0 5.2 0c0-1.2-.9-2.3-2.6-4.5z" fill="currentColor" fill-rule="evenodd"/>',
  },
  SUNOPHARMA: {
    colour: '#8a4a0f',
    tint: '#f9f1e8',
    mark: '<path d="M10 5.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM9 0.8h2v3H9zM9 16.2h2v3H9zM0.8 9h3v2h-3zM16.2 9h3v2h-3z" fill="currentColor"/>',
  },
  CYPLA: {
    colour: '#17517a',
    tint: '#edf3f8',
    mark: '<path d="M6.2 1h7.6A5.2 5.2 0 0 1 19 6.2v7.6a5.2 5.2 0 0 1-5.2 5.2H6.2A5.2 5.2 0 0 1 1 13.8V6.2A5.2 5.2 0 0 1 6.2 1zM8.3 4.6v3.7H4.6v3.4h3.7v3.7h3.4v-3.7h3.7V8.3h-3.7V4.6z" fill="currentColor" fill-rule="evenodd"/>',
  },
}
