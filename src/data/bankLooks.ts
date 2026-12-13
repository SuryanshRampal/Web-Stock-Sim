// The colours and symbol of each bank's files. Our own designs, not based on any real bank.

import type { Look } from '../files/bankPages.ts'

export const bankLooks: Record<string, Look> = {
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
}
