"use client";

import axios from "axios";
import { ImagePlusIcon, LoaderCircleIcon, UploadIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { uploadProfileImage } from "@/lib/authApi";
import { useAuthStore } from "@/store/useAuthStore";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ProfileImageUpload() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function uploadFile(imageFile: File) {
    setIsUploading(true);
    setError(null);
    setSuccess(false);

    try {
      const profileImage = await uploadProfileImage(imageFile);
      if (!user) throw new Error("Please sign in again to update your photo.");

      setUser({ ...user, profileImage });
      setFile(null);
      setPreviewUrl(null);
      setSuccess(true);
    } catch (uploadError) {
      if (axios.isAxiosError<{ message?: string }>(uploadError)) {
        setError(
          uploadError.response?.data.message ??
            "Could not upload your image. Please try again."
        );
      } else {
        setError("Could not upload your image. Please try again.");
      }
    } finally {
      setIsUploading(false);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const nextFile = input.files?.[0];
    input.value = "";

    if (!nextFile) return;

    setError(null);
    setSuccess(false);

    if (!ACCEPTED_TYPES.includes(nextFile.type)) {
      setFile(null);
      setPreviewUrl(null);
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }

    if (nextFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setPreviewUrl(null);
      setError("Choose an image smaller than 10 MB.");
      return;
    }

    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    void uploadFile(nextFile);
  }

  const initials = user?.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Avatar className="size-20">
        <AvatarImage
          key={previewUrl ?? user?.profileImage}
          src={previewUrl ?? user?.profileImage ?? undefined}
          alt={user?.fullName ?? "Profile image"}
        />
        <AvatarFallback className="text-lg">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            onChange={handleFileChange}
            aria-label="Choose a profile image"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={isUploading}
          >
            <ImagePlusIcon aria-hidden="true" />
            Choose photo
          </Button>
          {isUploading && (
            <p role="status" className="self-center text-sm text-muted-foreground">
              <LoaderCircleIcon className="mr-1 inline size-4 animate-spin" aria-hidden="true" />
              Saving photo…
            </p>
          )}
          {file && error && (
            <Button
              type="button"
              onClick={() => void uploadFile(file)}
            >
              <UploadIcon aria-hidden="true" />
              Retry upload
            </Button>
          )}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          JPEG, PNG, or WebP. Maximum file size: 10 MB.
        </p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="mt-2 text-sm text-green-700 dark:text-green-400">
            Profile photo saved and updated.
          </p>
        )}
      </div>
    </div>
  );
}
