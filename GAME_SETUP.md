# Voxel game deployment

The game uses `index.html` and `voxel-renderer.js` together with the Django
models and Channels consumer in `game_models.py` and `game_consumers.py`.
After adding the updated models to the Django application, generate and apply a
migration for its app label (`python manage.py makemigrations <app_label>` and
`python manage.py migrate`). The new `WorldDrop` table persists uncollected
saplings and apples; it must exist before deploying the updated consumer.
The `WorldConnection` table also requires a migration. It enforces one active
game connection per authenticated user across all rooms and server workers.
Connections renew a 60-second lease every 15 seconds; after a server crash, a
replacement connection can be made once the lease expires. All workers must
share the same database and have synchronized clocks.

Nearby players display their authenticated usernames above their avatars within
16 blocks. Their bodies turn with their view direction, and their heads tilt as
they look up or down. The consumer supplies names and orientation to both
existing and joining players. Avatars swing their limbs while walking and show
the selected item in their hand.

Players push one another on contact and can pass in narrow passages. Sword hits
knock players back farther with higher-tier materials; arrows also knock players
back. Deploy the updated consumer with the client to relay pushes and knockback.

The inventory's armor panel equips a cap, chestplate, leggings, and boots. Craft
them from copper, iron, gold, or diamond ore, select a piece in the hotbar and
click its armor slot (or drag it there). Click an occupied slot with a different
item selected to unequip it. The panel lists each piece and its contribution to
combat damage reduction; full sets protect by 12%, 24%, 36%, or 48% respectively.
Mixed sets add their individual protection values. Armor does not reduce fall
damage. Equipped pieces appear in the inventory preview and on multiplayer
avatars, using their ore's color. Equipped pieces are saved alongside the 27 inventory slots; old saves
remain supported. Deploy the updated consumer with the updated client so armor
and selected items are accepted and synchronized.

Hold Shift to crouch or X to crawl; on a controller hold the left stick
button (L3) or right stick button (R3), respectively. Touch controls also have
hold buttons for both. Crouching slows movement and prevents walking off edges;
crawling fits through one-block-high spaces. Players stay
low after releasing a control until there is enough overhead clearance to rise.
Deploy the updated consumer with the client to synchronize poses between players.

Leaf decay runs near active players. Unsupported leaves disappear gradually and
drop saplings and apples as they decay. An intact tree canopy yields at least
three saplings and apples; drops fall from the leaves and remain on the ground
until collected. Saplings, apples, and landed arrows within five blocks move
toward the player and are collected when there is room in the inventory;
apples can be eaten when health is below maximum.

Wood planks and stone can be crafted into slabs and stairs. Stairs rise in the
direction the player faces when placing them and form outer corners when they
meet perpendicular stairs. Slabs and stair steps can be walked up and down
without jumping.

Wood planks and stone also craft into slanted slabs (two per block). They rise
away from the placing player, form outer corners against perpendicular ramps,
and can be walked up and down smoothly. Deploy the updated consumer with the
client to preserve these items in multiplayer inventories.

Craft three ladders from seven sticks and place each against the side of a solid
block, slab, or stair. Walk toward a ladder to climb it; ladders cannot be placed
on top of or under a block. Deploy the updated consumer with the client so
ladder items remain in multiplayer inventories.
