<?php
/**
 * Who can do what with Modal Kit.
 *
 * @package ModalKit
 */

namespace ModalKit;

use WP_Error;
use WP_Role;

defined( 'ABSPATH' ) || exit;

/**
 * Five capabilities decide who can view results, edit, publish, pause every
 * modal and change settings. They sit on roles, so a role editor plugin can
 * manage them too, and administrators always have all five.
 *
 * Modals keep the post rules they always had (Authors and Contributors
 * draft, Editors publish): each of the post type's capabilities needs its
 * post capability, from `modal_kit_post_type_capabilities`, and the matching
 * Modal Kit capability. That second part only applies once the site's data
 * is upgraded, because the upgrade is what gives roles the capabilities.
 */
final class Access {

	/**
	 * View the Dashboard, results and the WordPress Dashboard widget.
	 */
	const VIEW = 'mk_view_dashboard';

	/**
	 * Create and edit modals.
	 */
	const EDIT = 'mk_edit_modals';

	/**
	 * Publish, schedule and unpublish modals, and change live ones.
	 */
	const PUBLISH = 'mk_publish_modals';

	/**
	 * Pause every modal and resume them.
	 */
	const PAUSE = 'mk_pause_all';

	/**
	 * Change Modal Kit's settings, including who can do what.
	 */
	const SETTINGS = 'mk_manage_settings';

	/**
	 * The first data version that has the capabilities on roles.
	 */
	const SINCE = '1.1.0';

	/**
	 * Which Modal Kit capability each of the post type's capabilities also
	 * needs ('' = none).
	 */
	const POST_TYPE = array(
		'edit_posts'             => self::EDIT,
		'edit_others_posts'      => self::EDIT,
		'edit_private_posts'     => self::EDIT,
		'edit_published_posts'   => self::PUBLISH,
		'publish_posts'          => self::PUBLISH,
		'read_private_posts'     => self::EDIT,
		'delete_posts'           => self::EDIT,
		'delete_others_posts'    => self::EDIT,
		'delete_private_posts'   => self::EDIT,
		'delete_published_posts' => self::PUBLISH,
		'create_posts'           => self::EDIT,
		'read'                   => '',
	);

	/**
	 * The post type's capability names, as WordPress builds them from
	 * capability_type, and the post type capability each one stands for.
	 *
	 * @var array<string, string>|null
	 */
	private static $names = null;

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_filter( 'map_meta_cap', array( __CLASS__, 'map' ), 10, 2 );
	}

	/**
	 * The five capabilities, in the order the Access screen lists them.
	 *
	 * @return string[]
	 */
	public static function all() {
		return array( self::VIEW, self::EDIT, self::PUBLISH, self::PAUSE, self::SETTINGS );
	}

	/**
	 * Whether the site's data has the capabilities on its roles.
	 *
	 * @return bool
	 */
	public static function enforced() {
		return version_compare( (string) get_option( Upgrade\Runner::OPTION, '0' ), self::SINCE, '>=' );
	}

	/**
	 * The capabilities a role gets when the site upgrades (or installs): the
	 * same as what it could already do. Administrators get all five, and
	 * Editors view results too. Any role that could draft modals keeps
	 * drafting, and any role that could publish them keeps publishing.
	 *
	 * @param WP_Role $role Role.
	 * @return string[]
	 */
	public static function defaults_for( WP_Role $role ) {
		if ( $role->has_cap( 'manage_options' ) ) {
			return self::all();
		}

		$base = PostType::capabilities();
		$caps = array();

		if ( 'editor' === $role->name ) {
			$caps[] = self::VIEW;
		}

		if ( $role->has_cap( $base['edit_posts'] ?? 'edit_posts' ) ) {
			$caps[] = self::EDIT;
		}

		if ( $role->has_cap( $base['publish_posts'] ?? 'edit_others_posts' ) ) {
			$caps[] = self::PUBLISH;
		}

		return $caps;
	}

	/**
	 * Gives every role its default capabilities. Never takes one away, so
	 * running it twice changes nothing.
	 *
	 * @return void
	 */
	public static function grant_defaults() {
		foreach ( wp_roles()->role_objects as $role ) {
			foreach ( self::defaults_for( $role ) as $cap ) {
				if ( ! $role->has_cap( $cap ) ) {
					$role->add_cap( $cap );
				}
			}
		}
	}

	/**
	 * Takes the capabilities off every role (uninstall).
	 *
	 * @return void
	 */
	public static function remove_all() {
		foreach ( wp_roles()->role_objects as $role ) {
			foreach ( self::all() as $cap ) {
				if ( $role->has_cap( $cap ) ) {
					$role->remove_cap( $cap );
				}
			}
		}
	}

	/**
	 * Turns the post type's own capability names into what they need: the
	 * post capability modals have always used, plus the Modal Kit capability.
	 * A capability a site changed through `modal_kit_post_type_capabilities`
	 * only needs what the site chose.
	 *
	 * @param string[] $caps Required capabilities.
	 * @param string   $cap  Capability checked.
	 * @return string[]
	 */
	public static function map( $caps, $cap ) {
		unset( $cap );

		$names = self::names();

		if ( ! $names || ! array_intersect( $caps, array_keys( $names ) ) ) {
			return $caps;
		}

		$base     = PostType::capabilities();
		$defaults = PostType::default_capabilities();
		$enforced = self::enforced();
		$mapped   = array();

		foreach ( $caps as $required ) {
			if ( ! isset( $names[ $required ] ) ) {
				$mapped[] = $required;
				continue;
			}

			$key      = $names[ $required ];
			$mapped[] = $base[ $key ] ?? $defaults[ $key ] ?? 'do_not_allow';
			$extra    = self::POST_TYPE[ $key ] ?? '';

			// Only the mapping a site left as it was gains the extra check.
			if ( $enforced && '' !== $extra && ( $base[ $key ] ?? null ) === ( $defaults[ $key ] ?? null ) ) {
				$mapped[] = $extra;
			}
		}

		return array_values( array_unique( $mapped ) );
	}

	/**
	 * The post type's capability names (edit_mk_modals…) and the capability
	 * each stands for (edit_posts…).
	 *
	 * @return array<string, string>
	 */
	private static function names() {
		if ( null === self::$names ) {
			$type = get_post_type_object( PostType::NAME );

			if ( ! $type ) {
				return array();
			}

			self::$names = array();

			foreach ( (array) $type->cap as $key => $name ) {
				if ( isset( self::POST_TYPE[ $key ] ) && 'read' !== $key && $name !== $key ) {
					self::$names[ $name ] = $key;
				}
			}
		}

		return self::$names;
	}

	/**
	 * Forgets the names (tests that register the post type again).
	 *
	 * @return void
	 */
	public static function flush() {
		self::$names = null;
	}

	/**
	 * Whether a role always has all five (it can manage the site).
	 *
	 * @param WP_Role $role Role.
	 * @return bool
	 */
	public static function is_locked( WP_Role $role ) {
		return $role->has_cap( 'manage_options' );
	}

	/**
	 * The post capability a role needs before a Modal Kit capability does
	 * anything for it ('' = none): editing needs the post capability modals
	 * are edited with, publishing the one they're published with.
	 *
	 * @param string $cap Modal Kit capability.
	 * @return string
	 */
	public static function needs( $cap ) {
		$base     = PostType::capabilities();
		$defaults = PostType::default_capabilities();

		if ( self::EDIT === $cap ) {
			return (string) ( $base['edit_posts'] ?? $defaults['edit_posts'] );
		}

		if ( self::PUBLISH === $cap ) {
			return (string) ( $base['publish_posts'] ?? $defaults['publish_posts'] );
		}

		return '';
	}

	/**
	 * The roles the Access screen lists: administrators first, then every
	 * role that can edit posts or already has a Modal Kit capability, in
	 * WordPress's order. Subscribers and customers aren't listed; a role
	 * editor plugin can still give them capabilities.
	 *
	 * @return WP_Role[] Roles by name.
	 */
	public static function listed_roles() {
		$roles  = array();
		$locked = array();

		foreach ( wp_roles()->role_objects as $name => $role ) {
			if ( self::is_locked( $role ) ) {
				$locked[ $name ] = $role;
				continue;
			}

			$has = false;

			foreach ( self::all() as $cap ) {
				$has = $has || $role->has_cap( $cap );
			}

			if ( $has || $role->has_cap( self::needs( self::EDIT ) ) ) {
				$roles[ $name ] = $role;
			}
		}

		/**
		 * Filters the roles Settings → Access lists. Administrators (roles
		 * that can manage options) are always listed, first.
		 *
		 * @param WP_Role[] $roles Roles by name, administrators left out.
		 */
		$roles = (array) apply_filters( 'modal_kit_access_roles', $roles );

		return $locked + array_filter(
			$roles,
			static function ( $role ) {
				return $role instanceof WP_Role && ! self::is_locked( $role );
			}
		);
	}

	/**
	 * What the Access screen shows: each role, what it has, and what it
	 * can't be given.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function screen() {
		$names = wp_roles()->get_names();
		$rows  = array();

		foreach ( self::listed_roles() as $name => $role ) {
			$locked = self::is_locked( $role );
			$caps   = array();
			$limits = array();

			foreach ( self::all() as $cap ) {
				$caps[ $cap ] = $locked || $role->has_cap( $cap );
				$needs        = self::needs( $cap );

				if ( ! $locked && '' !== $needs && ! $role->has_cap( $needs ) ) {
					$limits[ $cap ] = $needs;
				}
			}

			$rows[] = array(
				'name'   => (string) $name,
				'label'  => translate_user_role( $names[ $name ] ?? $name ),
				'locked' => $locked,
				'caps'   => $caps,
				'limits' => (object) $limits,
			);
		}

		return $rows;
	}

	/**
	 * Saves what each listed role may do. Administrators keep all five,
	 * publishing brings editing with it, a capability a role can't use is
	 * left as it was, and nobody can take away their own way back here.
	 *
	 * @param array<string, string[]> $changes Role name => the capabilities it should have.
	 * @param int                     $user_id Who is saving.
	 * @return true|WP_Error
	 */
	public static function save( array $changes, $user_id ) {
		$listed = self::listed_roles();
		$wanted = array();

		foreach ( $changes as $name => $caps ) {
			$name = (string) $name;

			if ( ! isset( $listed[ $name ] ) ) {
				/* translators: %s: role name. */
				return new WP_Error( 'modal_kit_access_role', sprintf( __( 'Modal Kit can’t change the %s role here.', 'modal-kit' ), $name ), array( 'status' => 400 ) );
			}

			$role = $listed[ $name ];

			// Administrators always have all five.
			if ( self::is_locked( $role ) ) {
				$wanted[ $name ] = self::all();
				continue;
			}

			$caps = array_values( array_intersect( self::all(), array_map( 'strval', (array) $caps ) ) );

			if ( in_array( self::PUBLISH, $caps, true ) && ! in_array( self::EDIT, $caps, true ) ) {
				$caps[] = self::EDIT;
			}

			foreach ( self::all() as $cap ) {
				$needs = self::needs( $cap );

				// Can't be used by this role: stays as it was.
				if ( '' !== $needs && ! $role->has_cap( $needs ) ) {
					$caps = array_values( array_diff( $caps, array( $cap ) ) );

					if ( $role->has_cap( $cap ) ) {
						$caps[] = $cap;
					}
				}
			}

			$wanted[ $name ] = $caps;
		}

		if ( ! self::keeps_settings( $wanted, $user_id ) ) {
			return new WP_Error( 'modal_kit_access_lockout', __( 'That would stop you changing these settings. Keep “Change settings” for one of your roles, or ask an administrator.', 'modal-kit' ), array( 'status' => 400 ) );
		}

		foreach ( $wanted as $name => $caps ) {
			$role = $listed[ $name ];

			foreach ( self::all() as $cap ) {
				if ( in_array( $cap, $caps, true ) && ! $role->has_cap( $cap ) ) {
					$role->add_cap( $cap );
				} elseif ( ! in_array( $cap, $caps, true ) && $role->has_cap( $cap ) ) {
					$role->remove_cap( $cap );
				}
			}
		}

		/**
		 * Fires after Settings → Access saves.
		 *
		 * @param array<string, string[]> $wanted Role name => its Modal Kit capabilities.
		 */
		do_action( 'modal_kit_access_saved', $wanted );

		return true;
	}

	/**
	 * Whether a person can still change settings once the roles have the
	 * capabilities asked for.
	 *
	 * @param array<string, string[]> $wanted  Role name => capabilities.
	 * @param int                     $user_id User.
	 * @return bool
	 */
	private static function keeps_settings( array $wanted, $user_id ) {
		$user = get_userdata( (int) $user_id );

		if ( ! $user || user_can( $user, 'manage_options' ) || ! empty( $user->caps[ self::SETTINGS ] ) ) {
			return true;
		}

		foreach ( $user->roles as $name ) {
			if ( isset( $wanted[ $name ] ) ) {
				if ( in_array( self::SETTINGS, $wanted[ $name ], true ) ) {
					return true;
				}
				continue;
			}

			$role = get_role( $name );

			if ( $role && $role->has_cap( self::SETTINGS ) ) {
				return true;
			}
		}

		return false;
	}
}
