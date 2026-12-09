"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateLocationDetails, type FormState } from "@/lib/actions/locations";
import { Pencil } from "lucide-react";

const initialState: FormState = {};

export function EditLocationDialog({
  location,
}: {
  location: {
    id: string;
    name: string;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
  };
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(async (prevState: FormState, formData: FormData) => {
    const result = await updateLocationDetails(prevState, formData);
    if (result.success) setOpen(false);
    return result;
  }, initialState);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Pencil className="size-4" />
        Edit
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Branch</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="location_id" value={location.id} />
          <div className="space-y-2">
            <Label htmlFor="edit-location-name">Name</Label>
            <Input id="edit-location-name" name="name" required defaultValue={location.name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-location-address">Address</Label>
            <Input id="edit-location-address" name="address" defaultValue={location.address ?? ""} placeholder="Street address" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input name="city" placeholder="City" defaultValue={location.city ?? ""} />
            <Input name="state" placeholder="State" defaultValue={location.state ?? ""} />
            <Input name="zip" placeholder="Zip" defaultValue={location.zip ?? ""} />
          </div>
          {state.error && <p className="text-sm text-destructive">{state.error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
