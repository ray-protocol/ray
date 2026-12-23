import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { ThemeChoice } from "@/lib/theme";

const CHOICES: ReadonlyArray<{
  readonly value: ThemeChoice;
  readonly label: string;
  readonly icon: typeof SunIcon;
}> = [
  { value: "system", label: "System theme", icon: MonitorIcon },
  { value: "light", label: "Light theme", icon: SunIcon },
  { value: "dark", label: "Dark theme", icon: MoonIcon },
];

type ThemeMenuProps = {
  readonly choice: ThemeChoice;
  readonly onChoose: (choice: ThemeChoice) => void;
};

export function ThemeMenu({ choice, onChoose }: ThemeMenuProps) {
  return (
    <DropdownMenuGroup>
      {CHOICES.map(({ value, label, icon: Icon }) => (
        <DropdownMenuItem key={value} onClick={() => onChoose(value)}>
          <Icon />
          {label}
          {choice === value ? <CheckIcon className="ml-auto" /> : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}
