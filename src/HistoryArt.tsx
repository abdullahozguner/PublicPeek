// Two distinct timelines end at the same stack of files. Decorative only.
// Imported reports never get a fabricated timeline.
export function HistoryArt({ scene }: { scene: 'after' | 'control' | 'limited' }) {
  return (
    <svg aria-hidden="true" className={'history-art ' + scene} viewBox="0 0 208 124" fill="none">
      <defs>
        <linearGradient id="paper" x1="0" y1="0" x2="0.6" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#ccd7eb" />
        </linearGradient>
        <linearGradient id="file-top" x2=".3" y2="1">
          <stop stopColor="#7487af" />
          <stop offset="1" stopColor="#242e49" />
        </linearGradient>
        <linearGradient id="coin" x2=".25" y2="1">
          <stop stopColor="#ffb462" />
          <stop offset="1" stopColor="#ff7115" />
        </linearGradient>
        <g id="stack">
          {[14, 7, 0].map((y) => (
            <g key={y} transform={'translate(0 ' + y + ')'}>
              <path
                d="M-29 0v4q0 2 3 4l22 11q4 2 8 0L26 8q3-2 3-4V0Z"
                fill={y ? '#7f94b6' : '#13213c'}
              />
              <path
                d="M-26-4l22-11q4-2 8 0L26-4q6 4 0 7L4 15q-4 2-8 0L-26 3q-6-3 0-7Z"
                fill={y ? 'url(#paper)' : 'url(#file-top)'}
                stroke={y ? '#f8fbff' : '#8394b1'}
                strokeWidth="1"
              />
            </g>
          ))}
          <path d="m-11-2 10-5 13 7L2 5z" fill="white" fillOpacity=".96" />
          <path d="m-2-4 7 3m-11-1 7 3" stroke="#8293af" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      </defs>
      {[0, 1].map((i) => {
        const selected = scene === 'after' ? i === 0 : scene === 'control' ? i === 1 : false
        return (
          <g key={i} transform={'translate(0 ' + (i ? 86 : 29) + ')'}>
            <g className={selected ? 'active-lane' : 'lane'}>
              <path
                d="M0 0h138q8 0 12 5l12 12"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeDasharray={selected ? 'none' : '4 4'}
              />
              {[34, 94].map((x, j) => (
                <g key={x} transform={'translate(' + x + ' 0)'}>
                  <circle r={i ? 8 : 16} cy="2" fill={selected ? '#c95613' : '#8094b8'} />
                  <circle
                    r={i ? 8 : 16}
                    fill={selected ? 'url(#coin)' : 'url(#paper)'}
                    stroke={selected ? '#ffc483' : '#adbcd5'}
                    strokeWidth="1"
                  />
                  {i ? (
                    <circle r="3.5" fill={selected ? 'white' : '#7384a3'} />
                  ) : (
                    <g
                      stroke={selected ? '#542208' : '#475b80'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.9"
                    >
                      {j ? (
                        <path d="M-6-8h8l5 5v12H-6zM2-8v5h5M-2 3h5" />
                      ) : (
                        <path d="M4-4v5a3 3 0 0 0 6 0A10 10 0 1 0 6 8M4 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0" />
                      )}
                    </g>
                  )}
                </g>
              ))}
            </g>
            <use href="#stack" x="167" y="-4" />
          </g>
        )
      })}
    </svg>
  )
}
