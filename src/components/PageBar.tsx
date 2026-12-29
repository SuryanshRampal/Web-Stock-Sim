// The top of the company page and the comparison page: the way home, the way back to
// trading, and a button that opens the guide.

interface Props {
  about: string // what is simulated on this page
  guided: boolean // is the guide open now?
  onGuide: () => void
}

export function PageBar({ about, guided, onGuide }: Props) {
  return (
    <header className="company-bar" inert={guided}>
      <a className="company-paper" href="#">
        The Dalal Street Post
      </a>
      <p>
        {about}, for learning only.{' '}
        <button className="company-link" onClick={onGuide}>
          Guide me
        </button>
      </p>
      <a className="company-back" href="#desk">
        Back to trading
      </a>
    </header>
  )
}
