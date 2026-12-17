import { EXAMPLE_LABEL } from "@/lib/store";

/** Marks the made-up readings on the public website. Shows nothing on your own computer. */
export const ExampleLabel = () => (EXAMPLE_LABEL ? <span className="example-label">Example data</span> : null);
