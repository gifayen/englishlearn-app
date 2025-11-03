"use client";

import * as React from "react";
import type { UnitData } from "@/app/reading-links/_types/unit";
import UnitHighlightModal from "./UnitHighlightModal";

type Props = {
  data: UnitData;
  buttonClassName?: string;
};

export default function UnitHighlightLauncher({ data, buttonClassName }: Props) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          buttonClassName ??
          "rounded-lg border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
        }
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        Unit highlight
      </button>
      <UnitHighlightModal open={open} onClose={() => setOpen(false)} data={data} />
    </>
  );
}
