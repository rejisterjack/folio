"use client";

import { useState } from "react";
import { Comparison } from "./comparison";

export function RollbackDemo() {
  const [restored, setRestored] = useState(false);
  return (
    <section aria-label="Interactive rollback example" className="demo">
      <div className="row spread demo-header">
        <code>support-reply</code>
        <span className="eyebrow">Interactive example</span>
      </div>
      <div className="demo-content stack">
        <Comparison
          from={1}
          to={2}
          lines={[
            {
              type: "same",
              left: "Answer in plain language.",
              right: "Answer in plain language.",
              leftNo: 1,
              rightNo: 1,
            },
            { type: "remove", left: "Keep it under 50 words.", leftNo: 2 },
            { type: "add", right: "Cover every detail.", rightNo: 2 },
            { type: "same", left: "Include a source.", right: "Include a source.", leftNo: 3, rightNo: 3 },
          ]}
        />
        <div className="row spread">
          <div className="entry" role="status">
            <strong>Production · v{restored ? 1 : 2}</strong>
            <p className="hint">
              {restored ? "The short reply is live again." : "Replies got too long after v2."}
            </p>
          </div>
          <button type="button" onClick={() => setRestored(!restored)}>
            {restored ? "Deploy v2" : "Roll back to v1"}
          </button>
        </div>
      </div>
    </section>
  );
}
