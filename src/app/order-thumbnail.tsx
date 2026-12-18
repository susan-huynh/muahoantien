"use client";

import Image from "next/image";
import { useState } from "react";

export function OrderThumbnail({ image, name }: { image?: string; name?: string }) {
  const [failedImage, setFailedImage] = useState<string>();
  if (image && image !== failedImage) {
    return <Image className="order-image" src={image} alt={name || "Ảnh sản phẩm"} width={80} height={80}
      loading="lazy" unoptimized referrerPolicy="no-referrer" onError={() => setFailedImage(image)} />;
  }
  return (
    <span className="order-image order-no-image" role="img" aria-label="Chưa có ảnh sản phẩm">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5V13" />
      </svg>
    </span>
  );
}
