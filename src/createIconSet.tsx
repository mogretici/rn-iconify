/**
 * createIconSet - Factory function for creating typed icon components
 *
 * v3.0 rewrite:
 * - React.memo + React.forwardRef
 * - useMergedIconProps (replaces inline ?? chains)
 * - Rest spread (new props automatically forwarded)
 * - Fuzzy matching in __DEV__ for typo suggestions
 */

import React from 'react';
import { IconRenderer } from './IconRenderer';
import { useMergedIconProps } from './theme';
import type { ForwardedIcon, ForwardedIconComponent, IconProps, IconRef } from './types';

/**
 * Capitalize first letter of a string
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Convert prefix to PascalCase component name
 * @example "mdi-light" -> "MdiLight"
 */
function toPascalCase(str: string): string {
  return str.split(/[-_]/).map(capitalize).join('');
}

/**
 * Icon names can be either `true` (key is the icon name) or `string` (mapped name)
 * This allows for sanitized keys like `_500px` to map to original names like `500px`
 */
type IconNameValue = true | string;

/**
 * Simple Levenshtein distance for __DEV__ fuzzy matching
 * Only used for "Did you mean?" suggestions on typos
 */
function levenshtein(a: string, b: string): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0]![j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = b[i - 1] === a[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost
      );
    }
  }

  return matrix[b.length]![a.length]!;
}

/**
 * Find the closest icon name within a reasonable edit distance
 */
function findClosestMatch(name: string, validNames: string[]): string | null {
  let bestMatch: string | null = null;
  let bestDistance = Infinity;
  const maxDistance = Math.max(2, Math.floor(name.length * 0.4));

  for (const validName of validNames) {
    const distance = levenshtein(name, validName);
    if (distance < bestDistance && distance <= maxDistance) {
      bestDistance = distance;
      bestMatch = validName;
    }
  }

  return bestMatch;
}

/**
 * Create a typed icon component for a specific icon set
 *
 * @param prefix - Icon set prefix (e.g., "mdi", "heroicons")
 * @param iconNames - Object with icon names as keys. Value is `true` for direct names,
 *                    or `string` for mapped names (e.g., `_500px: "500px"`)
 * @returns A typed React component for the icon set
 *
 * @example
 * ```tsx
 * const mdiIcons = { home: true, settings: true } as const;
 * type MdiIconName = keyof typeof mdiIcons;
 * export const Mdi = createIconSet<MdiIconName>('mdi', mdiIcons);
 *
 * // Usage
 * <Mdi name="home" size={24} color="blue" />
 * ```
 */
// The map does not have to cover `T`. Names upstream has renamed or hidden are
// part of the accepted type but deliberately absent from the object, because a
// union costs nothing at runtime and an object entry costs its every byte.
// Anything the map does not have falls through as itself, which is the name the
// Iconify API answers to.
export function createIconSet<T extends string>(
  prefix: string,
  iconNames: Readonly<Record<string, IconNameValue>>
): ForwardedIconComponent<IconProps<T>> {
  // Cache valid names for fuzzy matching (only computed once per icon set)
  let cachedValidNames: string[] | null = null;

  const IconComponent = React.memo<ForwardedIcon<IconProps<T>>>(
    React.forwardRef<IconRef, IconProps<T>>(function IconComponent(
      { name, accessibilityLabel, ...restProps },
      ref
    ) {
      // Merge with theme defaults (memoized internally)
      const mergedProps = useMergedIconProps(restProps);

      // Runtime validation with fuzzy matching
      if (__DEV__ && !(name in iconNames)) {
        if (!cachedValidNames) {
          cachedValidNames = Object.keys(iconNames);
        }
        const suggestion = findClosestMatch(name, cachedValidNames);
        const suggestionText = suggestion ? ` Did you mean "${suggestion}"?` : '';
        // Not "unknown": names upstream has renamed or hidden are typed but
        // deliberately absent from this list, and the API resolves them. This
        // says what is actually known — the name is not one of the current
        // ones — rather than claiming it does not exist.
        console.warn(
          `[rn-iconify] "${name}" is not a current ${toPascalCase(prefix)} icon; ` +
            `it will be requested from the Iconify API.${suggestionText}`
        );
      }

      // Resolve the name to ask the API for.
      //
      // `true` means the key is the name; a string means the key was sanitised
      // or the icon was renamed upstream, and the string is what to ask for.
      //
      // A name that is in neither falls through as itself rather than as
      // `undefined`. The generated lists are a snapshot of Iconify taken when
      // the package was built, so a genuinely valid icon added since then is
      // absent from them — and turning that into the literal string
      // "mdi:undefined" made it unfetchable for a reason that has nothing to
      // do with whether the icon exists. In development the warning above has
      // already said the name is unrecognised; in a release build this is the
      // difference between the icon appearing and never appearing.
      const mapped = iconNames[name];
      const actualName = mapped === true || mapped === undefined ? name : mapped;
      const iconName = `${prefix}:${actualName}`;

      return (
        <IconRenderer
          ref={ref}
          iconName={iconName}
          accessibilityLabel={accessibilityLabel ?? name}
          {...mergedProps}
        />
      );
    })
  );

  // Set display name for debugging
  IconComponent.displayName = `${toPascalCase(prefix)}Icon`;

  return IconComponent;
}

/**
 * Type helper for extracting icon name type from a component
 *
 * @example
 * ```tsx
 * type MdiIconName = IconNameType<typeof Mdi>;
 * ```
 */
export type IconNameType<T> = T extends React.ComponentType<IconProps<infer N>> ? N : never;
