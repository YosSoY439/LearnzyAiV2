"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  FileText,
  MessageSquare,
  UserPlus,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import type { NotificationView } from "@/lib/learning-types";
import type { Role } from "@/lib/types";

function notificationIcon(type: string) {
  switch (type) {
    case "HIGH_RISK_ALERT":
      return <AlertTriangle className="h-4 w-4 text-rose-600" />;
    case "JOIN_REQUEST":
    case "CLASSROOM_JOIN_APPROVED":
    case "CLASSROOM_JOIN_REJECTED":
      return <UserPlus className="h-4 w-4 text-amber-600" />;
    case "CLASSROOM_MESSAGE":
      return <MessageSquare className="h-4 w-4 text-sky-600" />;
    case "ASSIGNMENT_GRADED":
    case "ASSIGNMENT_SUBMITTED":
      return <CheckCircle2 className="h-4 w-4 text-teal-600" />;
    default:
      return <FileText className="h-4 w-4 text-slate-500" />;
  }
}

export function NotificationBell({ userRole }: { userRole: Role }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const enabled = userRole !== "SYSTEM_ADMIN";

  const notificationsQuery = useQuery({
    queryKey: ["learning", "notifications"],
    queryFn: async () => {
      try {
        return await authFetch<NotificationView[]>("/learning/notifications");
      } catch {
        return [] as NotificationView[];
      }
    },
    enabled,
    refetchInterval: 30_000,
    retry: false,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: number) =>
      authFetch<NotificationView>(`/learning/notifications/${id}/read`, {
        method: "PUT",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () =>
      authFetch<{ updatedCount: number }>("/learning/notifications/read-all", {
        method: "PUT",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "notifications"] });
    },
  });

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!enabled) return null;

  const items = notificationsQuery.data ?? [];
  const unreadCount = items.filter((item) => !item.isRead).length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) {
            notificationsQuery.refetch();
          }
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-teal-700"
        aria-label="การแจ้งเตือน"
        title="การแจ้งเตือน"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                การแจ้งเตือน
              </h3>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0
                  ? `ยังไม่ได้อ่าน ${unreadCount} รายการ`
                  : "อ่านครบทุกรายการแล้ว"}
              </p>
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={markAllReadMutation.isPending}
                onClick={() => markAllReadMutation.mutate()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                อ่านทั้งหมด
              </button>
            ) : null}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {notificationsQuery.isLoading ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                กำลังโหลดการแจ้งเตือน...
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                ยังไม่มีการแจ้งเตือนในขณะนี้
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) {
                      markReadMutation.mutate(item.id);
                    }
                  }}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                    item.isRead ? "bg-white" : "bg-teal-50/40"
                  }`}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white">
                    {notificationIcon(item.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs leading-snug ${
                          item.isRead
                            ? "font-medium text-slate-700"
                            : "font-semibold text-slate-900"
                        }`}
                      >
                        {item.title}
                      </p>
                      {!item.isRead ? (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-600" />
                      ) : null}
                    </div>
                    {item.body ? (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                        {item.body}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatDateTimeTh(item.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
