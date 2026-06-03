export default function ToggleButton({ active, color, dashType, label, onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 12px",
        background: active ? `${color}18` : "transparent",
        border: `1px solid ${active ? color : "#2a2a2a"}`,
        borderRadius: 6,
        color: active ? color : "#555",
        fontSize: 12,
        fontFamily: "inherit",
        fontWeight: 600,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        transition: "all 0.15s",
      }}
    >
      <svg width="20" height="10" aria-hidden="true">
        <line
          x1="0"
          y1="5"
          x2="20"
          y2="5"
          stroke={active ? color : "#555"}
          strokeWidth="2"
          strokeDasharray={
            dashType === "dashed" ? "6 3" : dashType === "dotted" ? "2 3" : "none"
          }
        />
      </svg>
      {label}
    </button>
  );
}
