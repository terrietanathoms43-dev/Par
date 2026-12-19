import type { ComponentProps } from "react";
export default function Link({ href, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      href={
        href?.startsWith("/staff")
          ? "https://parceliq.terrietanathoms43.chatgpt.site" + href
          : href
      }
    />
  );
}
