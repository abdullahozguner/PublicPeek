// Inline, self-contained illustrations. No delayed image requests after loading.
export function Artwork({ type }: { type: number }) {
  return (
    <svg className="art" aria-hidden="true" viewBox="0 0 132 114" fill="none">
      <defs>
        <linearGradient id={'wash' + type} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor={['#ffe8bf', '#faf7ff', '#f3f6ff'][type]} />
          <stop offset="1" stopColor={['#ffb352', '#c4a7ff', '#a8b6d1'][type]} />
        </linearGradient>
      </defs>
      {type === 0 ? (
        <g>
          <defs>
            <linearGradient id="orange" x1="0" x2="0.6" y2="1">
              <stop stopColor="#ffbe62" />
              <stop offset="1" stopColor="#ff8533" />
            </linearGradient>
            <linearGradient id="side" x2="0.5" y2="1">
              <stop stopColor="#ff9231" />
              <stop offset="1" stopColor="#e65313" />
            </linearGradient>
          </defs>
          <g transform="translate(2 0)">
            <path d="m22 34 39-20q4-2 8 0l39 20-43 23Z" fill="url(#wash0)" />
            <path d="m22 34 43 22v46L25 81q-3-2-3-6Z" fill="url(#orange)" />
            <path d="m108 34-43 22v46l40-21q3-2 3-6Z" fill="url(#side)" />
            <path d="M22 34 65 56l43-22" stroke="white" strokeOpacity=".48" strokeWidth="1.5" />
            <path d="m39 42.7 43-22 10 5-43 22V66l-10-5Z" fill="#fff2de" />
            <path d="m39 42.7 10 5V66l-10-5Z" fill="#ffdaaa" />
            <path d="M30 67 43 74m-13-2 8 4" stroke="#fff2d9" strokeWidth="2.8" strokeLinecap="round" />
            <path d="m80 69 14-7v12l-14 7Z" fill="white" opacity=".93" />
            <path d="m83 71 8-4m-8 7 5-2.5" stroke="#fe8b32" strokeWidth="1.5" />
          </g>
        </g>
      ) : type === 1 ? (
        <g>
          <defs>
            <linearGradient id="purple" x1=".2" x2=".7" y2="1">
              <stop stopColor="#c9a5ff" />
              <stop offset="1" stopColor="#7844d7" />
            </linearGradient>
          </defs>
          <rect
            x="26"
            y="21"
            width="57"
            height="72"
            rx="7"
            fill="url(#purple)"
            transform="rotate(-13 54 57)"
          />
          <rect
            x="32"
            y="17"
            width="57"
            height="74"
            rx="7"
            fill="#ccb5f9"
            stroke="#f5edff"
            transform="rotate(-2 60 54)"
          />
          <g transform="rotate(10 68 56)">
            <rect
              x="40"
              y="15"
              width="57"
              height="76"
              rx="7"
              fill="url(#wash1)"
              stroke="#af8df0"
              strokeWidth="1.2"
            />
            <path
              d="M52 31h19M52 42h32M52 51h32M52 60h21M52 69h13"
              stroke="#9060dc"
              strokeWidth="3.6"
              strokeLinecap="round"
              opacity=".75"
            />
          </g>
          <path
            d="M91 49Q94 70 114 73Q94 76 91 97Q88 76 68 73Q88 70 91 49Z"
            fill="url(#purple)"
            stroke="#faf6ff"
            strokeWidth="2"
          />
          <path d="M108 37Q109 46 117 47Q109 48 108 57Q107 48 99 47Q107 46 108 37Z" fill="#a979e9" />
        </g>
      ) : (
        <g>
          <defs>
            <linearGradient id="ink" x1="0" x2=".65" y2="1">
              <stop stopColor="#636e8b" />
              <stop offset="1" stopColor="#20283f" />
            </linearGradient>
          </defs>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={'translate(0 ' + (30 - i * 15) + ')'}>
              <path
                d="M20 34v6q0 3 4 5l37 20q5 3 10 0l37-20q4-2 4-5v-6Z"
                fill={['#7587ad', '#566686', '#181f32'][i]}
              />
              <path
                d="M24 30 61 11q5-3 10 0l37 19q8 4 0 9L71 59q-5 3-10 0L24 39q-8-5 0-9Z"
                fill={i === 2 ? 'url(#ink)' : 'url(#wash2)'}
                stroke={i === 2 ? '#707c95' : '#dce5f9'}
                strokeWidth="1.2"
              />
            </g>
          ))}
          <g stroke="white" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="m52 35 21 11M65 41q6 3 11 0l6-4M64 40q-5-3 0-6l6-4" />
            <ellipse cx="50" cy="34" rx="5.3" ry="3.6" fill="#fff" />
            <ellipse cx="75" cy="47" rx="5.3" ry="3.6" fill="#fff" />
            <ellipse cx="84" cy="35" rx="5.3" ry="3.6" fill="#fff" />
            <ellipse cx="72" cy="28" rx="5.3" ry="3.6" fill="#fff" />
          </g>
        </g>
      )}
    </svg>
  )
}
