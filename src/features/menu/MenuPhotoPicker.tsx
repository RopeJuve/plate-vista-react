import type { ChangeEvent, ReactNode } from "react";
import { MENU_SOURCE_ACCEPT } from "./menuSourceFiles";
import { buttonVariants, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The button that opens the photo picker for a menu import. Without a
 * `capture` attribute phones offer both the camera and the photo library.
 */
const MenuPhotoPicker = ({
  children,
  disabled = false,
  variant = "outline",
  size,
  className,
  onPhotos,
}: {
  children: ReactNode;
  disabled?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  onPhotos: (files: File[]) => void;
}) => {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // Cleared so picking the same photos again still counts as a change.
    event.target.value = "";
    onPhotos(files);
  };

  return (
    <label
      className={cn(
        buttonVariants({ variant, size }),
        "cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
        disabled && "pointer-events-none opacity-45",
        className
      )}
    >
      {children}
      <input
        type="file"
        accept={MENU_SOURCE_ACCEPT}
        multiple
        disabled={disabled}
        className="sr-only"
        onChange={handleChange}
      />
    </label>
  );
};

export default MenuPhotoPicker;
