export default function SetuLogo({ iconSize = 38 }) {
  return (
    <span className="wordmark" style={{ '--mark': iconSize + 'px' }}>
      <img alt="" src="/mark.svg" />
      SETU
    </span>
  );
}
