<?php
/**
 * A problem check.
 *
 * @package ModalKit
 */

namespace ModalKit\Health;

use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * One kind of problem the Dashboard's "Needs a look" panel lists. Add-ons
 * add their own through the `modal_kit_health_checks` filter.
 *
 * A problem found by run() is an array:
 * - key: string, unique within the check (e.g. the modal ID);
 * - modal: int, the modal it's about (0 for none);
 * - severity: 'error' or 'warning';
 * - data: array, whatever present(), fix() and undo() need.
 */
interface Check {

	/**
	 * Stable id, e.g. "trigger-never-fires". Lowercase letters, digits and
	 * hyphens.
	 *
	 * @return string
	 */
	public function id();

	/**
	 * Name in Settings → Dashboard → Problem checks.
	 *
	 * @return string
	 */
	public function label();

	/**
	 * How often it runs on its own: 'hourly' or 'daily'. "Check now" runs
	 * every check.
	 *
	 * @return string
	 */
	public function interval();

	/**
	 * Finds the problems there are now.
	 *
	 * @return array<int, array{key: string, modal: int, severity: string, data: array<string, mixed>}>
	 */
	public function run();

	/**
	 * Words and buttons for one problem, in the reader's language.
	 *
	 * Actions: { type: 'fix', label } (fix() does it, with Undo),
	 * { type: 'link', label, url } or { type: 'ignore', label }.
	 *
	 * @param array<string, mixed> $problem Problem.
	 * @return array{title: string, text: string, note?: string, actions: array<int, array<string, string>>}
	 */
	public function present( array $problem );

	/**
	 * Fixes a problem.
	 *
	 * @param array<string, mixed> $problem Problem.
	 * @return array<string, mixed>|WP_Error What undo() needs to put it back.
	 */
	public function fix( array $problem );

	/**
	 * Puts back what fix() changed.
	 *
	 * @param array<string, mixed> $problem Problem.
	 * @param array<string, mixed> $undo    What fix() returned.
	 * @return true|WP_Error
	 */
	public function undo( array $problem, array $undo );

	/**
	 * What the "Fixed" row says, e.g. "Welcome offer now opens after 5
	 * seconds."
	 *
	 * @param array<string, mixed> $problem Problem.
	 * @return string
	 */
	public function fixed_text( array $problem );
}
