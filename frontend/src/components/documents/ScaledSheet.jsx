import { useLayoutEffect, useRef, useState } from "react";

/**
 * Shows a fixed-width document (e.g. a 794px A4 sheet) at full size when there is room and
 * scales it down to fit narrower screens, like a PDF viewer — the layout never reflows,
 * so the preview keeps matching the PDF on phones.
 */
const ScaledSheet = ({ width = 794, className, children }) => {
    const outerRef = useRef(null);
    const innerRef = useRef(null);
    const [box, setBox] = useState({ scale: 1, height: undefined });

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) return undefined;

        const update = () => {
            const scale = Math.min(1, outer.clientWidth / width);
            setBox({ scale, height: inner.offsetHeight * scale });
        };
        const observer = new ResizeObserver(update);
        observer.observe(outer);
        observer.observe(inner);
        update();
        return () => observer.disconnect();
    }, [width]);

    return (
        <div ref={outerRef} className={className} style={{ width: "100%" }}>
            <div data-sheet-frame style={{ width: width * box.scale, height: box.height, margin: "0 auto" }}>
                <div
                    ref={innerRef}
                    data-sheet-scaled
                    style={{ width, transform: `scale(${box.scale})`, transformOrigin: "top left" }}
                >
                    {children}
                </div>
            </div>
        </div>
    );
};

export default ScaledSheet;
