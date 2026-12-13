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
}
