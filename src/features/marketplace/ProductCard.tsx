import { Link } from 'react-router-dom';
import { formatPrice } from './money';
import { ProductImage } from './components';
import type { ProductListRow } from './marketplaceSchemas';

export function ProductCard({ product, currency }: { product: ProductListRow; currency: string }) {
  return (
    <li className="group">
      <Link to={`/buy/product/${product.id}`} className="block space-y-3">
        <div className="relative aspect-[4/5] overflow-hidden bg-gray-100">
          <ProductImage path={product.image_path} alt={product.title} className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]" />
          {product.in_stock ? null : <span className="absolute left-2 top-2 border border-gray-200 bg-paper px-2 py-1 text-xs">Out of stock</span>}
        </div>
        <div>
          <p className="line-clamp-2 font-medium">{product.title}</p>
          <p className="text-sm text-gray-600">{product.org_name}</p>
          <p className="mt-1">{formatPrice(product.price_cents, currency)}</p>
        </div>
      </Link>
    </li>
  );
}
