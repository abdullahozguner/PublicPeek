import { useState, useMemo, useRef } from 'react'
import { pages } from './model'
export function PagedText({ text }: { text: string }) {
  const [index, setIndex] = useState(0)
  const parts = useMemo(() => pages(text), [text])
  const top = useRef<HTMLDivElement>(null)
  function go(n: number) {
    setIndex(n)
    top.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <div ref={top}>
      {parts.length > 1 && (
        <div className="pager">
          <button className="btn small" disabled={index === 0} onClick={() => go(index - 1)}>
            Previous
          </button>
          <span aria-live="polite">
            Page {index + 1} of {parts.length}
          </span>
          <button
            className="btn small"
            disabled={index === parts.length - 1}
            onClick={() => go(index + 1)}
          >
            Next
          </button>
        </div>
      )}
      <pre tabIndex={0}>{parts[index]}</pre>
    </div>
  )
}
