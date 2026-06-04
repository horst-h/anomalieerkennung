export default function ToggleButton({ active, color, dashType, label, onClick, disabled, animatedBorder = false }) {
  return (
    <button
      className="toggle-btn"
      onClick={onClick}
      disabled={disabled}
      style={{
        "--toggle-color": color,
        display: "inline-flex",
        padding: "6px 12px",
        background: active ? `${color}18` : "#ffffff",
        border: `1px solid ${animatedBorder ? "transparent" : active ? color : "#94a3b8"}`,
        borderRadius: 6,
        color: active ? color : "#334155",
        fontSize: 12,
        fontFamily: "inherit",
        fontWeight: 600,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled && !animatedBorder ? 0.5 : 1,
        transition: "all 0.15s",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <span className="toggle-btn__content">
        <svg width="20" height="10" aria-hidden="true">
          <line
            x1="0"
            y1="5"
            x2="20"
            y2="5"
            stroke={active ? color : "#334155"}
            strokeWidth="2"
            strokeDasharray={
              dashType === "dashed" ? "6 3" : dashType === "dotted" ? "2 3" : "none"
            }
          />
        </svg>
        {label}
      </span>
      {animatedBorder && (
        <svg className="toggle-btn__border" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
          <rect className="toggle-btn__border-track" x="1" y="1" width="98" height="34" rx="6" ry="6" pathLength="100" />
          <rect className="toggle-btn__border-runner" x="1" y="1" width="98" height="34" rx="6" ry="6" pathLength="100" />
        </svg>
      )}
    </button>
  );
}
