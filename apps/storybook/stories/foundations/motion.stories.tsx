import type { Meta, StoryObj } from "@storybook/react-vite";
import { Settings2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Label } from "@workspace/ui/components/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet";
import { Switch } from "@workspace/ui/components/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";

import { reduceMotion } from "../../src/reduced_motion";

const meta = {
  title: "Foundations/Motion",
  parameters: {
    docs: {
      description: {
        component:
          "The pace of what opens and leaves: `--motion-enter`, `--motion-panel`, `--motion-leave` and `--motion-ease`, in `globals.css`. The pieces already follow it: a screen never picks a duration or a curve.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function Reduced() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => (reduced ? reduceMotion() : undefined), [reduced]);

  return (
    <Label>
      <Switch checked={reduced} onCheckedChange={setReduced} />
      Less motion, as the system&apos;s setting asks
    </Label>
  );
}

/** The layers of Radix, as they really move; with less motion, they only fade. */
export const Pace: Story = {
  render: () => (
    <main className="grid justify-items-start gap-8 p-8">
      <Reduced />
      <div className="flex flex-wrap gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">Menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-40">
            <DropdownMenuItem>Edit</DropdownMenuItem>
            <DropdownMenuItem>Activity</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Preferences">
              <Settings2 />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Preferences</TooltipContent>
        </Tooltip>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Dialog</DialogTitle>
            <DialogDescription>
              Opens in place, at `--motion-enter`.
            </DialogDescription>
          </DialogContent>
        </Dialog>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">Sheet</Button>
          </SheetTrigger>
          <SheetContent>
            <div className="grid gap-2 p-4">
              <SheetTitle>Sheet</SheetTitle>
              <SheetDescription>
                Opens across the screen, at `--motion-panel`.
              </SheetDescription>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </main>
  ),
};
