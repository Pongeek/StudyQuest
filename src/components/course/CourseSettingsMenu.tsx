"use client";

import { useState, type ComponentProps } from "react";
import { Settings, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import DeleteCourseDialog from "@/components/course/DeleteCourseDialog";

type Props = Omit<ComponentProps<typeof DeleteCourseDialog>, "open" | "onOpenChange">;

/** Rarely used course actions, kept out of the way of studying. */
export default function CourseSettingsMenu(props: Props) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Course settings"
          className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <Settings aria-hidden className="w-5 h-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem
            variant="destructive"
            className="min-h-11 gap-2 px-3"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 aria-hidden className="w-4 h-4" />
            Delete course
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteCourseDialog {...props} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  );
}
