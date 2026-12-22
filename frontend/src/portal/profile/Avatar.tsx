// A person's passport photo in a circle, or their initials when there is none
// (or the picture can't be loaded).
import { useState } from "react";
import { initialsOf, profilePhotoUrl } from "./profileOptions";

type AvatarProps = {
  photo?: string;
  name: string;
  className: string; // sets the size and colours, e.g. "portal__avatar"
};

const Avatar = ({ photo, name, className }: AvatarProps) => {
  const [failedPhoto, setFailedPhoto] = useState("");

  if (photo && failedPhoto !== photo) {
    return (
      <img
        className={`${className} avatar-photo`}
        src={profilePhotoUrl(photo)}
        alt=""
        onError={() => setFailedPhoto(photo)}
      />
    );
  }
  return (
    <span className={className} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
};

export default Avatar;
