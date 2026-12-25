#!/usr/bin/env bash
#
# Checks that this commit can be released as a version, before release.yml
# spends time on tests. Writes `version` to the step's outputs.
#
# INPUT_VERSION and MOVE_TAG come from a run by hand. Otherwise the version is
# the pushed tag's.

set -euo pipefail

version="${INPUT_VERSION:-${GITHUB_REF_NAME}}"
version="${version#v}"
tag="v${version}"

fail() {
	echo "::error::$1"
	exit 1
}

if ! [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$ ]]; then
	fail "\"${version}\" isn't a version, such as 1.2.3 or 1.2.3-beta.1."
fi

if ! grep -Eq "^ \* Version: +${version//./\\.}[[:space:]]*$" modal-kit.php; then
	fail "modal-kit.php doesn't have the version ${version}."
fi

# Sites may have a published zip already, so it's never replaced.
if ! assets="$(gh release view "$tag" --json assets --jq '.assets[].name' 2>&1)" && [ "$assets" != "release not found" ]; then
	fail "Couldn't check the release: ${assets}"
fi
if grep -Fxq "modal-kit-${version}.zip" <<<"$assets" && grep -Fxq "modal-kit-${version}.zip.sig" <<<"$assets"; then
	fail "${tag} is already released. Raise the version instead."
fi

if [ "${GITHUB_EVENT_NAME}" = workflow_dispatch ]; then
	# An annotated tag has a second line, ending ^{}, with its commit.
	tagged="$(git ls-remote origin "refs/tags/${tag}" "refs/tags/${tag}^{}" | tail -n 1 | cut -f 1)"
	if [ -n "$tagged" ] && [ "$tagged" != "$(git rev-parse HEAD)" ] && [ "${MOVE_TAG:-false}" != true ]; then
		fail "${tag} is on another commit (${tagged:0:7}). Run this again with \"Move the tag\" ticked."
	fi
fi

echo "version=${version}" >> "$GITHUB_OUTPUT"
echo "Releasing ${tag} from $(git rev-parse --short HEAD)."
