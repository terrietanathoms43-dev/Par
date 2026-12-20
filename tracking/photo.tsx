import type { ComponentProps } from "react";
export default function Photo({
  src,
  alt,
  className,
  fetchPriority,
}: ComponentProps<"img">) {
  // The portal serves the same pre-compressed file from its static output.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      fetchPriority={fetchPriority}
    />
  );
}
