"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { getStoredUser, getToken, roleHomePath } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const token = getToken();
    const user = getStoredUser();
    if (token && user?.role) {
      router.replace(roleHomePath(user.role));
    } else {
      router.replace("/login");
    }
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8faf9] px-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
        <GraduationCap className="h-6 w-6" />
      </div>
      <p className="mt-4 text-sm font-medium text-slate-600">
        กำลังเข้าสู่พื้นที่ทำงาน LearnZy V2...
      </p>
    </div>
  );
}
