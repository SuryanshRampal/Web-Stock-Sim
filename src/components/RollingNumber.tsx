// A number whose digits roll to their new value, like an old price board.
// Only the rupees roll. The paise change too often, so rolling them is just noise.

import './RollingNumber.css'

const DIGITS = '0123456789'

export function RollingNumber({ text }: { text: string }) {
  const characters = [...text]
  const point = text.includes('.') ? text.indexOf('.') : text.length
  return (
    <span className="rolling">
      {/* Screen readers get the plain number instead of the moving digits. */}
      <span className="rolling-plain">{text}</span>
      <span className="rolling-characters" aria-hidden="true">
        {characters.map((character, i) => {
          // Count from the right, so the paise stay put when the number grows.
          const key = characters.length - i
          if (i > point || !DIGITS.includes(character)) return <span key={key}>{character}</span>
          return (
            <span className="rolling-digit" key={key}>
              <span style={{ transform: `translateY(-${Number(character) * 10}%)` }}>
                {[...DIGITS].map((digit) => (
                  <span key={digit}>{digit}</span>
                ))}
              </span>
            </span>
          )
        })}
      </span>
    </span>
  )
}
