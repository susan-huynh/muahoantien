"use client";

import Image from "next/image";
import { useState } from "react";

export function ProfileAvatar({ name, image }: { name: string; image?: string | null }) {
  const [failedImage, setFailedImage] = useState<string>();
  const words = name.split(/\s+/);
  const initials = words.filter((_, index) => index === 0 || index === words.length - 1)
    .map(word => Array.from(word)[0]).join("").toLocaleUpperCase("vi");

  return (
    <div className="profile-avatar" aria-hidden="true">
      {image && image !== failedImage ? (
        <Image src={image} alt="" width={144} height={144} unoptimized
          referrerPolicy="no-referrer" onError={() => setFailedImage(image)} />
      ) : initials}
    </div>
  );
}
