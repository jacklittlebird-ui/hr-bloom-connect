import { useState } from 'react';
import { ChevronsUpDown, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { permitPrintEmployeeIds, type PermitPrintList } from '@/lib/permitPrintLists';

interface Props {
  lists: PermitPrintList[];
  busy: boolean;
  onPrint: (ids: string[], label: string) => void;
}

export function PermitPrintListPicker({ lists, busy, onPrint }: Props) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('port_authority_monthly');
  const label = key === 'all' ? 'جميع قوائم التصاريح' : lists.find(list => list.key === key)?.label || 'اختر قائمة التصاريح';
  const ids = permitPrintEmployeeIds(lists, key);
  const choices = [{ key: 'all', label: 'جميع قوائم التصاريح' }, ...lists];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" role="combobox" aria-expanded={open} aria-label="قائمة التصاريح للطباعة" disabled={busy} className="w-full sm:w-80 justify-between gap-2">
            <span className="whitespace-pre-wrap break-words text-start">{label} ({ids.length})</span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] p-0" dir="rtl">
          <Command>
            <CommandInput placeholder="بحث عن قائمة التصاريح" />
            <CommandList>
              <CommandEmpty>لا توجد نتائج</CommandEmpty>
              <CommandGroup>
                {choices.map(choice => (
                  <CommandItem key={choice.key} value={choice.label} onSelect={() => { setKey(choice.key); setOpen(false); }} className="whitespace-pre-wrap break-words">
                    {choice.label} ({permitPrintEmployeeIds(lists, choice.key).length})
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <Button variant="secondary" disabled={busy || ids.length === 0} onClick={() => onPrint(ids, label)} className="gap-2">
        <Printer className="h-4 w-4" /> طباعة القائمة ({ids.length})
      </Button>
    </div>
  );
}