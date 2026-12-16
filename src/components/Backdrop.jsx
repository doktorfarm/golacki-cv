import ChapterBg from './ChapterBg'

/** Point-cloud canvas (ChapterBg) under a dot grid behind the white sections. The second layer (brighter dots) is masked to a
 *  circle around the cursor: components/Chrome.jsx writes --mx / --my. */
export default function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <ChapterBg />
      <i className="base" />
      <i className="lit" />
    </div>
  )
}
