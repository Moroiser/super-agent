import React, { useLayoutEffect, useRef } from "react";

// Source order stays authoritative. Each next card is placed into the current
// shortest column (leftmost on ties), so layout never re-sorts the feed data.
// A 1px grid row plus explicit reserved spacing keeps the visible vertical gap exact.
export default function Masonry({ children }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;

    let frame = 0;
    const layout = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const style = getComputedStyle(node);
        const rowGap =
          Number.parseFloat(style.getPropertyValue("--masonry-row-gap")) || 0;
        const columnGap = Number.parseFloat(style.columnGap) || 0;
        const minColumnWidth =
          Number.parseFloat(style.getPropertyValue("--masonry-min-column-width")) || 232;
        const maxColumns = Math.max(
          1,
          Number.parseInt(style.getPropertyValue("--masonry-max-columns"), 10) || 7,
        );
        const width = node.getBoundingClientRect().width;
        const columns = Math.max(
          1,
          Math.min(
            maxColumns,
            Math.floor((width + columnGap) / (minColumnWidth + columnGap)),
          ),
        );
        node.style.setProperty("--masonry-columns", String(columns));
        const heights = Array(columns).fill(0);

        for (const wrapper of node.children) {
          const card = wrapper.firstElementChild;
          if (!card) continue;
          const height = Math.max(1, Math.ceil(card.getBoundingClientRect().height));

          let column = 0;
          for (let index = 1; index < columns; index += 1) {
            if (heights[index] < heights[column]) column = index;
          }

          const start = Math.round(heights[column]) + 1;
          wrapper.style.gridColumnStart = String(column + 1);
          wrapper.style.gridRowStart = String(start);
          wrapper.style.gridRowEnd = `span ${height}`;
          heights[column] = start - 1 + height + rowGap;
        }
      });
    };

    const observer = new ResizeObserver(layout);
    observer.observe(node);
    for (const wrapper of node.children) {
      if (wrapper.firstElementChild) observer.observe(wrapper.firstElementChild);
    }
    layout();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [children]);

  return (
    <div className="masonry" ref={ref}>
      {React.Children.map(children, (child) => (
        <div className="masonry-item">{child}</div>
      ))}
    </div>
  );
}
