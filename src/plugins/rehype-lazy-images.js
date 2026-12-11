import { visit } from "unist-util-visit";

export function rehypeLazyImages() {
	return (tree) => {
		let firstImage = true;
		visit(tree, { type: "element", tagName: "img" }, ({ properties }) => {
			if (!firstImage) {
				properties.loading ??= "lazy";
				properties.decoding ??= "async";
			}
			firstImage = false;
		});
	};
}
